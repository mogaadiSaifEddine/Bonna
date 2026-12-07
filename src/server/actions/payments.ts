"use server";

import { and, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { clients, payments } from "@/db/schema";
import { rateLimitAction } from "@/lib/rate-limit";
import { saveUpload, UploadError, DOC_TYPES } from "@/lib/uploads";
import { cleanText, type ActionResult } from "@/lib/validation";
import { notifyOrderEvent } from "@/server/notifications";
import { getOrderAccess } from "@/server/orders";

const schema = z.object({
  orderId: z.uuid(),
  t: z.string().max(64).optional(),
  reference: cleanText(120).optional(),
});

/** Client uploads a bank transfer / D17 receipt for the order's deposit. */
export async function submitDepositReceipt(formData: FormData): Promise<ActionResult> {
  const limit = await rateLimitAction("receipt", 10, 3600);
  if (!limit.ok) return { ok: false, error: "rate_limited" };

  const parsed = schema.safeParse({
    orderId: formData.get("orderId"),
    t: formData.get("t") || undefined,
    reference: formData.get("reference") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "validation" };
  const access = await getOrderAccess(parsed.data.orderId, parsed.data.t);
  if (!access || access.via === "staff") return { ok: false, error: "not_found" };
  const { order } = access;
  if (order.status === "cancelled" || order.depositMillimes <= 0) return { ok: false, error: "not_due" };

  const [payment] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.orderId, order.id), eq(payments.type, "deposit"), inArray(payments.status, ["pending", "rejected", "submitted"])))
    .orderBy(desc(payments.createdAt))
    .limit(1);
  if (!payment) return { ok: false, error: "not_due" };

  const file = formData.get("receipt");
  if (!(file instanceof File)) return { ok: false, error: "empty" };
  const [client] = await db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, order.clientId)).limit(1);

  try {
    const upload = await saveUpload({
      file,
      kind: "receipt",
      visibility: "private",
      ownerUserId: client?.userId ?? null,
      orderId: order.id,
      allowed: DOC_TYPES,
    });
    await db
      .update(payments)
      .set({ status: "submitted", receiptUploadId: upload.id, reference: parsed.data.reference ?? null, note: null })
      .where(eq(payments.id, payment.id));
  } catch (e) {
    if (e instanceof UploadError) return { ok: false, error: e.code };
    throw e;
  }

  await notifyOrderEvent(order.id, "receipt_submitted").catch((e) => console.error(e));
  revalidatePath(`/[locale]/suivi/${order.id}`, "page");
  return { ok: true };
}
