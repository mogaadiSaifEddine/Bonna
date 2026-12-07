import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { db as Db } from "@/db";
import { orderItems, orderStatusHistory, orders, payments, type OrderStatus } from "@/db/schema";
import {
  assertTransition,
  DESIGN_PHASE,
  deriveDesignStatus,
  statusAfterApproval,
  type Actor,
  type ItemDesignStatus,
  type TransitionContext,
} from "@/lib/order-state";
import { depositFor } from "@/lib/pricing";
import { activatePackSubscriptions } from "@/server/subscriptions";

type Tx = Parameters<Parameters<typeof Db.transaction>[0]>[0];
type Order = typeof orders.$inferSelect;

export async function loadContext(tx: Tx, order: Pick<Order, "id" | "depositMillimes">): Promise<TransitionContext> {
  const [items, pays] = await Promise.all([
    tx.select({ s: orderItems.designStatus }).from(orderItems).where(eq(orderItems.orderId, order.id)),
    tx.select().from(payments).where(and(eq(payments.orderId, order.id), eq(payments.status, "confirmed"))),
  ]);
  const design = items.map((i) => i.s).filter((s) => s !== "not_required");
  return {
    depositMillimes: order.depositMillimes,
    depositConfirmed: pays.some((p) => p.type === "deposit" || p.type === "full"),
    balanceConfirmed: pays.some((p) => p.type === "balance" || p.type === "full"),
    allItemsApproved: design.every((s) => s === "approved"),
  };
}

/**
 * Validates and applies a status change + history row. Returns the list of
 * statuses entered (for notifications after commit).
 */
export async function changeStatus(
  tx: Tx,
  order: Order,
  to: OrderStatus,
  actor: Actor,
  actorId: string | null,
  note?: string | null,
): Promise<OrderStatus[]> {
  const ctx = await loadContext(tx, order);
  assertTransition(order.status, to, actor, ctx);
  await tx
    .update(orders)
    .set({
      status: to,
      approvedAt: to === "approved" ? new Date() : order.approvedAt,
      cancelledReason: to === "cancelled" ? (note ?? null) : order.cancelledReason,
    })
    .where(eq(orders.id, order.id));
  await tx.insert(orderStatusHistory).values({ orderId: order.id, fromStatus: order.status, toStatus: to, actorId, note: note ?? null });
  order.status = to;
  const entered: OrderStatus[] = [to];
  if (to === "completed") await activatePackSubscriptions(tx, order, actorId);
  if (to === "approved") {
    const next = statusAfterApproval(ctx);
    entered.push(...(await changeStatus(tx, order, next, "system", null)));
  }
  return entered;
}

/** Re-derives the order status from its items during the design phase. */
export async function syncDesignStatus(tx: Tx, orderId: string, actorId: string | null): Promise<OrderStatus[]> {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || !DESIGN_PHASE.includes(order.status)) return [];
  const items = await tx.select({ s: orderItems.designStatus }).from(orderItems).where(eq(orderItems.orderId, orderId));
  const derived = deriveDesignStatus(items.map((i) => i.s as ItemDesignStatus));
  if (derived === order.status) return [];
  return changeStatus(tx, order, derived, "system", actorId);
}

/** Recomputes total + deposit after extra fees; updates the unpaid deposit amount. */
export async function recalcTotals(tx: Tx, orderId: string) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return;
  const total = order.subtotalMillimes + order.deliveryFeeMillimes + order.extraFeesMillimes;
  const deposit = depositFor(total, order.depositPercent);
  await tx.update(orders).set({ totalMillimes: total, depositMillimes: deposit }).where(eq(orders.id, orderId));
  await tx
    .update(payments)
    .set({ amountMillimes: deposit })
    .where(and(eq(payments.orderId, orderId), eq(payments.type, "deposit"), inArray(payments.status, ["pending", "rejected"])));
}
