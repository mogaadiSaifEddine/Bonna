import "server-only";
import { and, desc, eq, gte, isNotNull, isNull, lt, ne, sql, sum, count } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, payments, restaurants, subscriptions } from "@/db/schema";
import { addDays, todayInTunis } from "@/lib/subscription";

export type Range = { from: string; to: string }; // inclusive dates (Tunis)

export function parseRange(sp: { from?: string | string[]; to?: string | string[] }): Range {
  const today = todayInTunis();
  const ok = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const to = ok(sp.to) ? sp.to : today;
  const from = ok(sp.from) ? sp.from : `${addDays(today, -364).slice(0, 7)}-01`;
  return from <= to ? { from, to } : { from: to, to: from };
}

/** [from 00:00, to+1 00:00) in Africa/Tunis. */
const bounds = (r: Range, col: typeof payments.confirmedAt | typeof orders.createdAt) =>
  and(
    gte(col, sql`(${r.from}::date)::timestamp at time zone 'Africa/Tunis'`),
    lt(col, sql`((${r.to}::date + 1))::timestamp at time zone 'Africa/Tunis'`),
  );

/** Cash in: confirmed payments by month, split print orders vs subscriptions. */
export async function revenueByMonth(r: Range) {
  const month = sql<string>`to_char(${payments.confirmedAt} at time zone 'Africa/Tunis', 'YYYY-MM')`;
  const kind = sql<string>`case when ${payments.type} = 'subscription' then 'subscriptions' else 'orders' end`;
  const rows = await db
    .select({ month, kind, total: sum(payments.amountMillimes).mapWith(Number), n: count() })
    .from(payments)
    .where(and(eq(payments.status, "confirmed"), isNotNull(payments.confirmedAt), bounds(r, payments.confirmedAt)))
    .groupBy(month, kind)
    .orderBy(month);
  const months = [...new Set(rows.map((x) => x.month))];
  return months.map((m) => {
    const o = rows.find((x) => x.month === m && x.kind === "orders");
    const s = rows.find((x) => x.month === m && x.kind === "subscriptions");
    return { month: m, orders: o?.total ?? 0, subscriptions: s?.total ?? 0, total: (o?.total ?? 0) + (s?.total ?? 0), payments: (o?.n ?? 0) + (s?.n ?? 0) };
  });
}

export async function ordersSummary(r: Range) {
  const [row] = await db
    .select({
      n: count(),
      value: sum(orders.totalMillimes).mapWith(Number),
      cancelled: sql<number>`count(*) filter (where ${orders.status} = 'cancelled')`.mapWith(Number),
      completed: sql<number>`count(*) filter (where ${orders.status} in ('delivered','completed'))`.mapWith(Number),
    })
    .from(orders)
    .where(and(isNull(orders.deletedAt), bounds(r, orders.createdAt)));
  const active = row.n - row.cancelled;
  const [valueActive] = await db
    .select({ v: sum(orders.totalMillimes).mapWith(Number) })
    .from(orders)
    .where(and(isNull(orders.deletedAt), ne(orders.status, "cancelled"), bounds(r, orders.createdAt)));
  return { orders: row.n, cancelled: row.cancelled, completed: row.completed, booked: valueActive.v ?? 0, average: active ? Math.round((valueActive.v ?? 0) / active) : 0 };
}

export async function topProducts(r: Range, limit = 8) {
  return db
    .select({
      name: sql<Record<string, string>>`(array_agg(${orderItems.name}))[1]`,
      quantity: sum(orderItems.quantity).mapWith(Number),
      revenue: sum(orderItems.lineTotalMillimes).mapWith(Number),
      lines: count(),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(isNull(orders.deletedAt), ne(orders.status, "cancelled"), isNull(orderItems.parentItemId), bounds(r, orders.createdAt)))
    .groupBy(sql`coalesce(${orderItems.productId}, ${orderItems.packId})`)
    .orderBy(desc(sum(orderItems.lineTotalMillimes)))
    .limit(limit);
}

/** Outstanding money: deposits/balances not yet confirmed on live orders. */
export async function receivables() {
  const [row] = await db
    .select({
      receipts: sql<number>`count(*) filter (where ${payments.status} = 'submitted')`.mapWith(Number),
      pending: sql<number>`coalesce(sum(${payments.amountMillimes}) filter (where ${payments.status} in ('pending','submitted')), 0)`.mapWith(Number),
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(ne(orders.status, "cancelled"));
  return row;
}

export async function paymentsForExport(r: Range) {
  return db
    .select({
      confirmedAt: payments.confirmedAt,
      type: payments.type,
      method: payments.method,
      amount: payments.amountMillimes,
      reference: payments.reference,
      orderNumber: orders.number,
      contact: orders.contactName,
      restaurant: sql<string | null>`coalesce(${restaurants.name}, r2.name)`,
      note: payments.note,
    })
    .from(payments)
    .leftJoin(orders, eq(orders.id, payments.orderId))
    .leftJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .leftJoin(subscriptions, eq(subscriptions.id, payments.subscriptionId))
    .leftJoin(sql`restaurants r2`, sql`r2.id = ${subscriptions.restaurantId}`)
    .where(and(eq(payments.status, "confirmed"), isNotNull(payments.confirmedAt), bounds(r, payments.confirmedAt)))
    .orderBy(payments.confirmedAt);
}

/** Confirmed cash in per Tunis day for the last `days` days (zero-filled), for sparklines. */
export async function cashInByDay(days = 30) {
  const to = todayInTunis();
  const from = addDays(to, -(days - 1));
  const day = sql<string>`to_char(${payments.confirmedAt} at time zone 'Africa/Tunis', 'YYYY-MM-DD')`;
  const rows = await db
    .select({ day, total: sum(payments.amountMillimes).mapWith(Number) })
    .from(payments)
    .where(and(eq(payments.status, "confirmed"), isNotNull(payments.confirmedAt), bounds({ from, to }, payments.confirmedAt)))
    .groupBy(day);
  const byDay = new Map(rows.map((r) => [r.day, r.total]));
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(from, i);
    return { day: d, total: byDay.get(d) ?? 0 };
  });
}

/** Booked order value per restaurant (non-cancelled orders created in the range). */
export async function ordersByRestaurant(r: Range, limit = 10) {
  return db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      orders: count(),
      value: sum(orders.totalMillimes).mapWith(Number),
    })
    .from(orders)
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(and(isNull(orders.deletedAt), ne(orders.status, "cancelled"), bounds(r, orders.createdAt)))
    .groupBy(restaurants.id, restaurants.name)
    .orderBy(desc(sum(orders.totalMillimes)))
    .limit(limit);
}
