import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, orders } from "@/db/schema";
import { getCurrentUser, isStaff, type SessionUser } from "@/lib/auth/session";
import { verifyOrderToken } from "@/lib/order-access";

export async function nextOrderNumber(tx: Pick<typeof db, "execute"> = db): Promise<string> {
  const res = await tx.execute<{ seq: number }>(sql`select nextval('order_number_seq')::int as seq`);
  return `BN-${new Date().getFullYear()}-${res.rows[0].seq}`;
}

export type OrderAccess = {
  order: typeof orders.$inferSelect;
  user: SessionUser | null;
  /** staff = admin/designer; owner = signed-in client owning the order; token = signed link. */
  via: "staff" | "owner" | "token";
};

/**
 * Authorizes access to one order: staff, the owning client, or a valid signed
 * order token. Returns null when access is denied (callers render 404).
 */
export async function getOrderAccess(orderId: string, token?: string | null): Promise<OrderAccess | null> {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), isNull(orders.deletedAt)))
    .limit(1);
  if (!order) return null;
  const user = await getCurrentUser();
  if (user && isStaff(user)) return { order, user, via: "staff" };
  if (user) {
    const [client] = await db.select({ id: clients.id }).from(clients).where(eq(clients.userId, user.id)).limit(1);
    if (client?.id === order.clientId) return { order, user, via: "owner" };
  }
  if (verifyOrderToken(orderId, token)) return { order, user, via: "token" };
  return null;
}
