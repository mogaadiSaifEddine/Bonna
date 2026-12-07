"use server";

import { and, eq, inArray, max, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { approvals, orderItems, orders, payments, proofComments, proofs, restaurants, users, type OrderStatus } from "@/db/schema";
import { assertRole, AuthError } from "@/lib/auth/session";
import { canUploadProof, TransitionError, type ItemDesignStatus } from "@/lib/order-state";
import { DOC_TYPES, saveUpload, UploadError } from "@/lib/uploads";
import { cleanText } from "@/lib/validation";
import { notifyOrderEvent, whatsAppLinkFor, type OrderEvent } from "@/server/notifications";
import { revalidatePublicMenu } from "@/server/menus";
import { changeStatus, syncDesignStatus } from "@/server/workflow";

export type AdminResult = { ok: true; whatsappUrl?: string } | { ok: false; error: string };
type R = Promise<AdminResult>;

async function guard(roles: ("admin" | "designer")[], fn: (user: Awaited<ReturnType<typeof assertRole>>) => Promise<AdminResult>): Promise<AdminResult> {
  try {
    const user = await assertRole(roles);
    return await fn(user);
  } catch (e) {
    if (e instanceof AuthError) return { ok: false as const, error: e.code };
    if (e instanceof TransitionError) return { ok: false as const, error: e.reason };
    if (e instanceof UploadError) return { ok: false as const, error: e.code };
    throw e;
  }
}

async function getOrder(orderId: string) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  return o ?? null;
}

async function finish(orderId: string, events: OrderEvent[]) {
  for (const e of events) await notifyOrderEvent(orderId, e).catch((err) => console.error("[notify]", err));
  revalidatePath(`/[locale]/admin/commandes/${orderId}`, "page");
  revalidatePath(`/[locale]/admin/commandes`, "page");
  revalidatePath(`/[locale]/suivi/${orderId}`, "layout");
  const order = await getOrder(orderId);
  if (order?.restaurantId && events.includes("completed")) {
    const [r] = await db.select({ slug: restaurants.slug }).from(restaurants).where(eq(restaurants.id, order.restaurantId)).limit(1);
    if (r) revalidatePublicMenu(r.slug);
  }
  return order && events.length ? await whatsAppLinkFor(order, events[events.length - 1]) : undefined;
}

const uuid = z.uuid();

/* ------------------------------ assignment ------------------------------ */

export async function assignDesigner(orderId: string, designerId: string | null): R {
  return guard(["admin", "designer"], async (user) => {
    if (!uuid.safeParse(orderId).success) return { ok: false, error: "validation" };
    // Designers may only assign themselves.
    if (user.role === "designer" && designerId !== user.id) return { ok: false, error: "forbidden" };
    if (designerId) {
      const [d] = await db.select({ role: users.role }).from(users).where(eq(users.id, designerId)).limit(1);
      if (!d || d.role === "client") return { ok: false, error: "validation" };
    }
    await db.update(orders).set({ assignedDesignerId: designerId }).where(eq(orders.id, orderId));
    await finish(orderId, []);
    return { ok: true };
  });
}

/* -------------------------------- proofs -------------------------------- */

export async function uploadProof(formData: FormData): R {
  return guard(["admin", "designer"], async (user) => {
    const parsed = z
      .object({ orderId: uuid, itemId: uuid, note: cleanText(1000).optional() })
      .safeParse({ orderId: formData.get("orderId"), itemId: formData.get("itemId"), note: formData.get("note") || undefined });
    if (!parsed.success) return { ok: false, error: "validation" };
    const { orderId, itemId, note } = parsed.data;
    const [item] = await db.select().from(orderItems).where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId))).limit(1);
    const order = await getOrder(orderId);
    if (!item || !order || order.status === "cancelled") return { ok: false, error: "not_found" };
    if (!canUploadProof(item.designStatus as ItemDesignStatus)) return { ok: false, error: "locked" };
    const file = formData.get("file");
    if (!(file instanceof File)) return { ok: false, error: "empty" };

    const upload = await saveUpload({ file, kind: "proof", visibility: "private", ownerUserId: user.id, orderId, allowed: DOC_TYPES });
    const events = await db.transaction(async (tx) => {
      const [{ v }] = await tx.select({ v: max(proofs.version) }).from(proofs).where(eq(proofs.orderItemId, itemId));
      await tx.insert(proofs).values({ orderItemId: itemId, version: (v ?? 0) + 1, uploadId: upload.id, note: note ?? null, createdById: user.id });
      await tx.update(orderItems).set({ designStatus: "proof_sent" }).where(eq(orderItems.id, itemId));
      if (!order.assignedDesignerId && user.role === "designer") {
        await tx.update(orders).set({ assignedDesignerId: user.id }).where(eq(orders.id, orderId));
      }
      return syncDesignStatus(tx, orderId, user.id);
    });
    // Always tell the client a new proof is ready, even if the order status didn't change.
    const all: OrderEvent[] = events.includes("proof_sent") ? events : [...events, "proof_sent"];
    return { ok: true, whatsappUrl: await finish(orderId, all) };
  });
}

/** "I have my file": staff confirms the client's file is printable → locked proof v1, item approved. */
export async function acceptClientFile(orderId: string, itemId: string): R {
  return guard(["admin", "designer"], async (user) => {
    if (!uuid.safeParse(orderId).success || !uuid.safeParse(itemId).success) return { ok: false, error: "validation" };
    const [item] = await db.select().from(orderItems).where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId))).limit(1);
    if (!item?.printFileUploadId || item.designMode !== "own_file" || item.designStatus === "approved") return { ok: false, error: "locked" };
    const events = await db.transaction(async (tx) => {
      const [{ v }] = await tx.select({ v: max(proofs.version) }).from(proofs).where(eq(proofs.orderItemId, itemId));
      const [proof] = await tx
        .insert(proofs)
        .values({ orderItemId: itemId, version: (v ?? 0) + 1, uploadId: item.printFileUploadId!, note: "Fichier client validé pour impression", createdById: user.id, lockedAt: new Date() })
        .returning();
      await tx.update(orderItems).set({ designStatus: "approved", approvedProofId: proof.id }).where(eq(orderItems.id, itemId));
      await tx.insert(approvals).values({ proofId: proof.id, orderItemId: itemId, userId: user.id, version: proof.version });
      return syncDesignStatus(tx, orderId, user.id);
    });
    return { ok: true, whatsappUrl: await finish(orderId, events) };
  });
}

export async function setCommentResolved(commentId: string, resolved: boolean, orderId: string): R {
  return guard(["admin", "designer"], async () => {
    if (!uuid.safeParse(commentId).success) return { ok: false, error: "validation" };
    await db.update(proofComments).set({ resolved }).where(eq(proofComments.id, commentId));
    await finish(orderId, []);
    return { ok: true };
  });
}

/* -------------------------------- status -------------------------------- */

const MANUAL: OrderStatus[] = ["in_design", "printing", "shipped", "delivered", "completed", "cancelled", "deposit_pending", "deposit_paid"];

export async function setOrderStatus(orderId: string, to: OrderStatus, note?: string): R {
  return guard(["admin", "designer"], async (user) => {
    if (!uuid.safeParse(orderId).success || !MANUAL.includes(to)) return { ok: false, error: "validation" };
    const order = await getOrder(orderId);
    if (!order) return { ok: false, error: "not_found" };
    const cleanNote = note ? note.slice(0, 500) : null;
    const events = await db.transaction((tx) => changeStatus(tx, order, to, user.role, user.id, cleanNote));
    return { ok: true, whatsappUrl: await finish(orderId, events) };
  });
}

/* ------------------------------- payments ------------------------------- */

export async function confirmPayment(paymentId: string): R {
  return guard(["admin"], async (user) => {
    if (!uuid.safeParse(paymentId).success) return { ok: false, error: "validation" };
    const [p] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!p?.orderId || p.status === "confirmed") return { ok: false, error: "not_found" };
    const orderId = p.orderId;
    const events = await db.transaction(async (tx) => {
      await tx.update(payments).set({ status: "confirmed", confirmedById: user.id, confirmedAt: new Date(), note: null }).where(eq(payments.id, paymentId));
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (p.type === "deposit" && order.status === "deposit_pending") {
        return changeStatus(tx, order, "deposit_paid", "admin", user.id);
      }
      return [] as OrderStatus[];
    });
    return { ok: true, whatsappUrl: await finish(orderId, events) };
  });
}

export async function rejectPayment(paymentId: string, note: string): R {
  return guard(["admin"], async (user) => {
    if (!uuid.safeParse(paymentId).success) return { ok: false, error: "validation" };
    const [p] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!p?.orderId || p.status === "confirmed") return { ok: false, error: "not_found" };
    await db.update(payments).set({ status: "rejected", note: note.slice(0, 300) || null, confirmedById: user.id }).where(eq(payments.id, paymentId));
    await finish(p.orderId, []);
    return { ok: true };
  });
}

/** Records the balance collected (cash on delivery by default). */
export async function recordBalance(orderId: string, method: "cod" | "bank_transfer" | "d17" = "cod"): R {
  return guard(["admin"], async (user) => {
    if (!uuid.safeParse(orderId).success) return { ok: false, error: "validation" };
    const order = await getOrder(orderId);
    if (!order) return { ok: false, error: "not_found" };
    const [{ paid }] = await db
      .select({ paid: sum(payments.amountMillimes) })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.status, "confirmed"), inArray(payments.type, ["deposit", "balance", "full"])));
    const due = order.totalMillimes - Number(paid ?? 0);
    if (due <= 0) return { ok: false, error: "nothing_due" };
    await db.insert(payments).values({
      orderId, type: "balance", method, amountMillimes: due, status: "confirmed", confirmedById: user.id, confirmedAt: new Date(),
    });
    await finish(orderId, []);
    return { ok: true };
  });
}
