"use server";

import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import {
  clients,
  deliveryZones,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  restaurants,
  users,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/session";
import { cartSchema, type CartLine } from "@/lib/cart/types";
import { orderToken } from "@/lib/order-access";
import { activeProvider } from "@/lib/payments";
import { computeOrderTotals, type OrderTotals } from "@/lib/pricing";
import { rateLimitAction } from "@/lib/rate-limit";
import { slugify } from "@/lib/slug";
import { cleanText, emailSchema, fieldErrors, requiredText, tnPhone, type ActionResult } from "@/lib/validation";
import { nextOrderNumber } from "@/server/orders";
import { notifyOrderEvent } from "@/server/notifications";
import { quoteCart, type QuotedLine } from "@/server/quote";
import { getSetting } from "@/server/settings";

/* --------------------------------- quote -------------------------------- */

export type CartQuote = {
  ok: boolean;
  lines: Pick<QuotedLine, "key" | "ok" | "error" | "name" | "optionsSnapshot" | "quantity" | "unitPriceMillimes" | "designFeeMillimes" | "lineTotalMillimes">[];
  totals: OrderTotals;
  onlinePayment: boolean;
};

/** Prices the cart server-side (used by the cart and checkout pages). */
export async function quoteCartAction(rawLines: unknown, governorate?: string | null): Promise<CartQuote | null> {
  const parsed = cartSchema.safeParse(rawLines);
  if (!parsed.success) return null;
  const [q, depositPercent] = await Promise.all([quoteCart(parsed.data), getSetting("deposit_percent")]);
  let fee = 0;
  if (governorate) {
    const [zone] = await db.select().from(deliveryZones).where(eq(deliveryZones.code, governorate)).limit(1);
    fee = zone?.active ? zone.feeMillimes : 0;
  }
  return {
    ok: q.ok,
    lines: q.lines.map(({ key, ok, error, name, optionsSnapshot, quantity, unitPriceMillimes, designFeeMillimes, lineTotalMillimes }) => ({
      key, ok, error, name, optionsSnapshot, quantity, unitPriceMillimes, designFeeMillimes, lineTotalMillimes,
    })),
    totals: computeOrderTotals({ lineTotals: q.lines.filter((l) => l.ok).map((l) => l.lineTotalMillimes), deliveryFeeMillimes: fee, depositPercent }),
    onlinePayment: !!activeProvider(),
  };
}

/* -------------------------------- checkout ------------------------------- */

const checkoutSchema = z.object({
  name: requiredText(120),
  phone: tnPhone,
  email: emailSchema,
  businessName: cleanText(120).optional(),
  governorate: requiredText(40),
  city: cleanText(80).optional(),
  address: requiredText(300),
  notes: cleanText(2000).optional(),
  paymentMethod: z.enum(["bank_transfer", "d17", "online", "cod"]),
  locale: z.enum(["fr", "ar", "en"]).default("fr"),
  acceptTerms: z.literal(true),
  cart: cartSchema.min(1),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;

export async function placeOrder(input: CheckoutInput): Promise<ActionResult<{ orderId: string; token: string; number: string }>> {
  const limit = await rateLimitAction("checkout", 5, 600);
  if (!limit.ok) return { ok: false, error: "rate_limited" };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation", fieldErrors: fieldErrors(parsed.error) };
  const data = parsed.data;

  const [zone] = await db
    .select()
    .from(deliveryZones)
    .where(and(eq(deliveryZones.code, data.governorate), eq(deliveryZones.active, true)))
    .limit(1);
  if (!zone) return { ok: false, error: "validation", fieldErrors: { governorate: "invalid" } };

  const quote = await quoteCart(data.cart as CartLine[]);
  if (!quote.ok) return { ok: false, error: "cart_invalid" };

  const depositPercent = await getSetting("deposit_percent");
  const totals = computeOrderTotals({
    lineTotals: quote.lines.map((l) => l.lineTotalMillimes),
    deliveryFeeMillimes: zone.feeMillimes,
    depositPercent,
  });
  // A deposit is required for custom print orders; COD only when no deposit is due.
  if (data.paymentMethod === "cod" && totals.depositMillimes > 0) return { ok: false, error: "deposit_required" };
  if (data.paymentMethod === "online" && !activeProvider()) return { ok: false, error: "online_unavailable" };

  const sessionUser = await getCurrentUser();
  if (sessionUser && sessionUser.role !== "client") return { ok: false, error: "staff_account" };
  const email = sessionUser?.email ?? data.email;

  let createdAccount = false;
  const result = await db.transaction(async (tx) => {
    /* user + client */
    let [user] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
    if (user && user.role !== "client") throw new CheckoutError("staff_account");
    if (!user) {
      [user] = await tx
        .insert(users)
        .values({ name: data.name, email, phone: data.phone, locale: data.locale, role: "client" })
        .returning();
      createdAccount = true;
    }
    let [client] = await tx.select().from(clients).where(eq(clients.userId, user.id)).limit(1);
    if (!client) {
      [client] = await tx
        .insert(clients)
        .values({
          userId: user.id,
          companyName: data.businessName || null,
          phone: data.phone,
          whatsapp: data.phone,
          governorate: data.governorate,
          city: data.city || null,
          address: data.address,
        })
        .returning();
    }

    /* restaurant (optional) */
    let restaurantId: string | null = null;
    if (data.businessName) {
      const existing = await tx
        .select({ id: restaurants.id, name: restaurants.name })
        .from(restaurants)
        .where(and(eq(restaurants.clientId, client.id), isNull(restaurants.deletedAt)));
      const match = existing.find((r) => r.name.toLowerCase() === data.businessName!.toLowerCase());
      if (match) restaurantId = match.id;
      else {
        let slug = slugify(data.businessName);
        const taken = await tx.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, slug)).limit(1);
        if (taken.length) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
        const [r] = await tx
          .insert(restaurants)
          .values({ clientId: client.id, slug, name: data.businessName, governorate: data.governorate, city: data.city || null, address: data.address, phone: data.phone, whatsapp: data.phone })
          .returning({ id: restaurants.id });
        restaurantId = r.id;
      }
    }

    /* order */
    const number = await nextOrderNumber(tx);
    const [order] = await tx
      .insert(orders)
      .values({
        number,
        clientId: client.id,
        restaurantId,
        status: "brief_received",
        contactName: data.name,
        contactPhone: data.phone,
        contactEmail: email,
        governorate: data.governorate,
        city: data.city || null,
        address: data.address,
        notes: data.notes || null,
        locale: data.locale,
        subtotalMillimes: totals.subtotalMillimes,
        deliveryFeeMillimes: totals.deliveryFeeMillimes,
        totalMillimes: totals.totalMillimes,
        depositPercent: totals.depositPercent,
        depositMillimes: totals.depositMillimes,
        paymentMethod: data.paymentMethod,
      })
      .returning();

    let position = 0;
    for (const l of quote.lines) {
      if (l.line.kind === "product" && l.product) {
        await tx.insert(orderItems).values({
          orderId: order.id,
          productId: l.product.id,
          name: l.name,
          options: l.optionsSnapshot,
          quantity: l.quantity,
          unitPriceMillimes: l.unitPriceMillimes,
          lineTotalMillimes: l.lineTotalMillimes,
          designMode: l.product.requiresDesign ? l.line.designMode : null,
          designStatus: l.product.requiresDesign ? "awaiting_brief" : "not_required",
          freeRevisions: l.product.freeRevisions,
          position: position++,
        });
      } else if (l.line.kind === "pack" && l.pack) {
        const [parent] = await tx
          .insert(orderItems)
          .values({
            orderId: order.id,
            packId: l.pack.id,
            name: l.name,
            quantity: l.quantity,
            unitPriceMillimes: l.unitPriceMillimes,
            lineTotalMillimes: l.lineTotalMillimes,
            designStatus: "not_required",
            position: position++,
          })
          .returning({ id: orderItems.id });
        for (const it of l.pack.items) {
          const snapshot = Object.entries(it.options).map(([group, code]) => ({
            group,
            code,
            label: it.product.options.find((o) => o.group === group && o.code === code)?.label ?? { fr: code },
          }));
          await tx.insert(orderItems).values({
            orderId: order.id,
            parentItemId: parent.id,
            productId: it.product.id,
            name: it.product.name,
            options: snapshot,
            quantity: it.quantity * l.quantity,
            unitPriceMillimes: 0,
            lineTotalMillimes: 0,
            designMode: it.product.requiresDesign ? "we_design" : null,
            designStatus: it.product.requiresDesign ? "awaiting_brief" : "not_required",
            freeRevisions: it.product.freeRevisions,
            position: position++,
          });
        }
      }
    }

    await tx.insert(orderStatusHistory).values({ orderId: order.id, fromStatus: null, toStatus: "brief_received", actorId: user.id });
    if (totals.depositMillimes > 0) {
      await tx.insert(payments).values({
        orderId: order.id,
        type: "deposit",
        method: data.paymentMethod,
        amountMillimes: totals.depositMillimes,
        status: "pending",
      });
    }
    return { order, user };
  }).catch((e) => {
    if (e instanceof CheckoutError) return e;
    throw e;
  });

  if (result instanceof CheckoutError) return { ok: false, error: result.code };
  const { order } = result;

  // Side effects after commit (never block the order on email failures).
  await notifyOrderEvent(order.id, "order_placed").catch((e) => console.error("[checkout] notify failed", e));
  if (createdAccount || !sessionUser) {
    await auth.api
      .signInMagicLink({ body: { email, callbackURL: "/compte" }, headers: await headers() })
      .catch((e) => console.error("[checkout] magic link failed", e));
  }

  return { ok: true, data: { orderId: order.id, token: orderToken(order.id), number: order.number } };
}

class CheckoutError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
