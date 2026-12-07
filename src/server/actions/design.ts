"use server";

import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { approvals, clients, designBriefs, orderItems, orders, products, proofComments, proofs } from "@/db/schema";
import { canReviewProof, TransitionError, type ItemDesignStatus } from "@/lib/order-state";
import { revisionFee } from "@/lib/pricing";
import { hashIp, ipFrom, rateLimitAction } from "@/lib/rate-limit";
import { DOC_TYPES, preflight, saveUpload, UploadError } from "@/lib/uploads";
import { cleanText, type ActionResult } from "@/lib/validation";
import { notifyOrderEvent, type OrderEvent } from "@/server/notifications";
import { getOrderAccess, type OrderAccess } from "@/server/orders";
import { getSetting } from "@/server/settings";
import { recalcTotals, syncDesignStatus } from "@/server/workflow";

const base = z.object({ orderId: z.uuid(), t: z.string().max(64).optional() });

async function access(orderId: string, t?: string | null): Promise<OrderAccess | null> {
  return getOrderAccess(orderId, t);
}

async function ownerUserId(clientId: string) {
  const [c] = await db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, clientId)).limit(1);
  return c?.userId ?? null;
}

async function notifyAll(orderId: string, events: OrderEvent[]) {
  for (const e of events) await notifyOrderEvent(orderId, e).catch((err) => console.error("[notify]", err));
}

function revalidateOrder(orderId: string) {
  revalidatePath(`/[locale]/suivi/${orderId}`, "layout");
  revalidatePath(`/[locale]/admin/commandes/${orderId}`, "page");
}

async function getItem(orderId: string, itemId: string) {
  const [item] = await db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)))
    .limit(1);
  return item ?? null;
}

/* --------------------------------- brief -------------------------------- */

const briefSchema = base.extend({
  itemId: z.uuid(),
  businessName: cleanText(120).optional(),
  texts: cleanText(4000).optional(),
  menuContent: cleanText(20000).optional(),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(6).default([]),
  style: cleanText(60).optional(),
  references: cleanText(2000).optional(),
  notes: cleanText(4000).optional(),
});

export async function saveBrief(formData: FormData): Promise<ActionResult> {
  const limit = await rateLimitAction("brief", 30, 3600);
  if (!limit.ok) return { ok: false, error: "rate_limited" };
  const parsed = briefSchema.safeParse({
    orderId: formData.get("orderId"),
    t: formData.get("t") || undefined,
    itemId: formData.get("itemId"),
    businessName: formData.get("businessName") ?? undefined,
    texts: formData.get("texts") ?? undefined,
    menuContent: formData.get("menuContent") ?? undefined,
    colors: formData.getAll("colors").filter(Boolean),
    style: formData.get("style") ?? undefined,
    references: formData.get("references") ?? undefined,
    notes: formData.get("notes") ?? undefined,
  });
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;
  const acc = await access(d.orderId, d.t);
  if (!acc) return { ok: false, error: "not_found" };
  const item = await getItem(d.orderId, d.itemId);
  if (!item || item.designMode !== "we_design") return { ok: false, error: "not_found" };
  if (["approved", "not_required"].includes(item.designStatus) || acc.order.status === "cancelled") return { ok: false, error: "locked" };

  const owner = await ownerUserId(acc.order.clientId);
  const [existing] = await db.select().from(designBriefs).where(eq(designBriefs.orderItemId, item.id)).limit(1);

  try {
    let logoUploadId = existing?.logoUploadId ?? null;
    const logo = formData.get("logo");
    if (logo instanceof File && logo.size > 0) {
      logoUploadId = (await saveUpload({ file: logo, kind: "logo", ownerUserId: owner, orderId: d.orderId, allowed: DOC_TYPES })).id;
    }
    const assetIds = [...(existing?.assetUploadIds ?? [])];
    for (const f of formData.getAll("assets")) {
      if (f instanceof File && f.size > 0 && assetIds.length < 8) {
        assetIds.push((await saveUpload({ file: f, kind: "brief_asset", ownerUserId: owner, orderId: d.orderId, allowed: DOC_TYPES })).id);
      }
    }
    const values = {
      businessName: d.businessName || null,
      texts: d.texts || null,
      menuContent: d.menuContent || null,
      colors: d.colors,
      style: d.style || null,
      references: d.references || null,
      notes: d.notes || null,
      logoUploadId,
      assetUploadIds: assetIds,
    };
    const events = await db.transaction(async (tx) => {
      if (existing) await tx.update(designBriefs).set(values).where(eq(designBriefs.id, existing.id));
      else await tx.insert(designBriefs).values({ orderItemId: item.id, ...values });
      if (item.designStatus === "awaiting_brief") {
        await tx.update(orderItems).set({ designStatus: "in_design" }).where(eq(orderItems.id, item.id));
      }
      return syncDesignStatus(tx, d.orderId, acc.user?.id ?? null);
    });
    await notifyAll(d.orderId, events);
  } catch (e) {
    if (e instanceof UploadError) return { ok: false, error: e.code };
    throw e;
  }
  revalidateOrder(d.orderId);
  return { ok: true };
}

/* --------------------------- "I have my file" --------------------------- */

export async function uploadPrintFile(formData: FormData): Promise<ActionResult<{ ok: boolean; warnings: string[]; errors: string[] }>> {
  const limit = await rateLimitAction("printfile", 20, 3600);
  if (!limit.ok) return { ok: false, error: "rate_limited" };
  const parsed = base.extend({ itemId: z.uuid() }).safeParse({
    orderId: formData.get("orderId"), t: formData.get("t") || undefined, itemId: formData.get("itemId"),
  });
  if (!parsed.success) return { ok: false, error: "validation" };
  const acc = await access(parsed.data.orderId, parsed.data.t);
  if (!acc) return { ok: false, error: "not_found" };
  const item = await getItem(parsed.data.orderId, parsed.data.itemId);
  if (!item || item.designMode !== "own_file") return { ok: false, error: "not_found" };
  if (item.designStatus === "approved" || acc.order.status === "cancelled") return { ok: false, error: "locked" };
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "empty" };

  const [product] = item.productId
    ? await db.select({ specs: products.specs }).from(products).where(eq(products.id, item.productId)).limit(1)
    : [];
  try {
    const upload = await saveUpload({ file, kind: "print_file", ownerUserId: await ownerUserId(acc.order.clientId), orderId: item.orderId, allowed: DOC_TYPES });
    const result = preflight(upload, product?.specs);
    const events = await db.transaction(async (tx) => {
      await tx
        .update(orderItems)
        .set({ printFileUploadId: upload.id, preflight: result, designStatus: item.designStatus === "awaiting_brief" ? "in_design" : item.designStatus })
        .where(eq(orderItems.id, item.id));
      return syncDesignStatus(tx, item.orderId, acc.user?.id ?? null);
    });
    await notifyAll(item.orderId, events);
    revalidateOrder(item.orderId);
    return { ok: true, data: { ok: result.ok, warnings: result.warnings, errors: result.errors } };
  } catch (e) {
    if (e instanceof UploadError) return { ok: false, error: e.code };
    throw e;
  }
}

/* ------------------------------- comments ------------------------------- */

const commentSchema = base.extend({
  proofId: z.uuid(),
  x: z.number().min(0).max(100).nullable().optional(),
  y: z.number().min(0).max(100).nullable().optional(),
  body: z.string().trim().min(1).max(2000),
});

async function loadProof(orderId: string, proofId: string) {
  const [row] = await db
    .select({ proof: proofs, item: orderItems })
    .from(proofs)
    .innerJoin(orderItems, eq(orderItems.id, proofs.orderItemId))
    .where(and(eq(proofs.id, proofId), eq(orderItems.orderId, orderId)))
    .limit(1);
  if (!row) return null;
  const [latest] = await db
    .select({ id: proofs.id })
    .from(proofs)
    .where(eq(proofs.orderItemId, row.item.id))
    .orderBy(desc(proofs.version))
    .limit(1);
  return { ...row, isLatest: latest?.id === proofId };
}

export async function addProofComment(input: z.input<typeof commentSchema>): Promise<ActionResult<{ id: string }>> {
  const limit = await rateLimitAction("comment", 60, 3600);
  if (!limit.ok) return { ok: false, error: "rate_limited" };
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;
  const acc = await access(d.orderId, d.t);
  if (!acc) return { ok: false, error: "not_found" };
  const p = await loadProof(d.orderId, d.proofId);
  if (!p || p.proof.lockedAt) return { ok: false, error: "locked" };
  const hasPin = d.x != null && d.y != null;
  const [row] = await db
    .insert(proofComments)
    .values({
      proofId: d.proofId,
      authorId: acc.user?.id ?? (await ownerUserId(acc.order.clientId)),
      x: hasPin ? d.x : null,
      y: hasPin ? d.y : null,
      body: d.body.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""),
    })
    .returning({ id: proofComments.id });
  if (acc.via !== "staff") await notifyAll(d.orderId, ["comment_added"]);
  revalidateOrder(d.orderId);
  return { ok: true, data: { id: row.id } };
}

/* -------------------------- request changes / approve -------------------------- */

const reviewSchema = base.extend({ proofId: z.uuid(), message: cleanText(2000).optional() });

export async function requestChanges(input: z.input<typeof reviewSchema>): Promise<ActionResult<{ feeMillimes: number }>> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;
  const acc = await access(d.orderId, d.t);
  if (!acc || acc.via === "staff") return { ok: false, error: "not_found" };
  const p = await loadProof(d.orderId, d.proofId);
  if (!p || !p.isLatest || !canReviewProof(p.item.designStatus as ItemDesignStatus)) return { ok: false, error: "locked" };

  const comments = await db.select({ id: proofComments.id }).from(proofComments).where(eq(proofComments.proofId, d.proofId)).limit(1);
  if (comments.length === 0 && !d.message) return { ok: false, error: "comment_required" };

  const feePerRound = await getSetting("extra_revision_fee_millimes");
  const fee = revisionFee(p.item.revisionsUsed, p.item.freeRevisions, feePerRound);
  const authorId = acc.user?.id ?? (await ownerUserId(acc.order.clientId));

  try {
    const events = await db.transaction(async (tx) => {
      if (d.message) await tx.insert(proofComments).values({ proofId: d.proofId, authorId, body: d.message });
      await tx
        .update(orderItems)
        .set({ designStatus: "changes_requested", revisionsUsed: p.item.revisionsUsed + 1 })
        .where(eq(orderItems.id, p.item.id));
      if (fee > 0) {
        await tx.update(orders).set({ extraFeesMillimes: acc.order.extraFeesMillimes + fee }).where(eq(orders.id, d.orderId));
        await recalcTotals(tx, d.orderId);
      }
      return syncDesignStatus(tx, d.orderId, authorId);
    });
    await notifyAll(d.orderId, events);
  } catch (e) {
    if (e instanceof TransitionError) return { ok: false, error: e.reason };
    throw e;
  }
  revalidateOrder(d.orderId);
  return { ok: true, data: { feeMillimes: fee } };
}

export async function approveProof(input: z.input<typeof reviewSchema> & { confirm: boolean }): Promise<ActionResult> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success || input.confirm !== true) return { ok: false, error: "validation" };
  const d = parsed.data;
  const acc = await access(d.orderId, d.t);
  if (!acc || acc.via === "staff") return { ok: false, error: "not_found" };
  const p = await loadProof(d.orderId, d.proofId);
  if (!p || !p.isLatest || !canReviewProof(p.item.designStatus as ItemDesignStatus)) return { ok: false, error: "locked" };

  const h = await headers();
  const userId = acc.user?.id ?? (await ownerUserId(acc.order.clientId));
  try {
    const events = await db.transaction(async (tx) => {
      const now = new Date();
      await tx.update(proofs).set({ lockedAt: now }).where(eq(proofs.id, p.proof.id));
      await tx.update(orderItems).set({ designStatus: "approved", approvedProofId: p.proof.id }).where(eq(orderItems.id, p.item.id));
      await tx.insert(approvals).values({
        proofId: p.proof.id,
        orderItemId: p.item.id,
        userId,
        version: p.proof.version,
        ipHash: hashIp(ipFrom(h)),
        userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
      });
      return syncDesignStatus(tx, d.orderId, userId);
    });
    await notifyAll(d.orderId, events);
  } catch (e) {
    if (e instanceof TransitionError) return { ok: false, error: e.reason };
    throw e;
  }
  revalidateOrder(d.orderId);
  return { ok: true };
}

