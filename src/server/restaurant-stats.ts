import "server-only";
import { and, asc, eq, gte, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { linkScans, menuOrderItems, menuOrders, serviceRequests, shortLinks } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import {
  MIN_HUMAN_ACCEPT_SECONDS, REVENUE_STATUSES, STATS_TZ, fillDaily, type HeatRow, type StatsRange,
} from "@/lib/restaurant-stats";
import { can } from "@/lib/team";
import { restaurantOpsRole } from "@/server/team";

/**
 * Single access check for the statistics tab: Bonna staff, the owner and
 * team managers (capability "stats"); waiters do not see statistics.
 * Every query below takes a restaurantId that must come from this check.
 */
export async function restaurantStatsAccess(user: SessionUser, restaurantId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(restaurantId)) return null;
  const access = await restaurantOpsRole(user, restaurantId);
  return access && can(access.role, "stats") ? access.restaurant : null;
}

const ts = (d: Date) => sql`${d.toISOString()}::timestamptz`;
// Inlined constant (not a bind parameter) so SELECT and GROUP BY expressions are identical.
const TZ = sql.raw(`'${STATS_TZ}'`);
const num = (expr: SQL) => sql<number>`coalesce(${expr}, 0)`.mapWith(Number);
const nullableNum = (expr: SQL) => sql<number | null>`${expr}`.mapWith((v) => (v == null ? null : Number(v)));
const localDay = (col: SQL | typeof linkScans.scannedAt | typeof menuOrders.createdAt) =>
  sql<string>`to_char(${col} at time zone ${TZ}, 'YYYY-MM-DD')`;
const heatCols = (col: typeof linkScans.scannedAt | typeof menuOrders.createdAt) => ({
  dow: sql<number>`extract(isodow from ${col} at time zone ${TZ})`.mapWith(Number),
  hour: sql<number>`extract(hour from ${col} at time zone ${TZ})`.mapWith(Number),
});

/* Scans --------------------------------------------------------------------- */

/** Scans of every (non-deleted) link of the restaurant, current period vs previous. */
export async function scanStatsForRestaurant(restaurantId: string, range: StatsRange) {
  const links = await db
    .select({ id: shortLinks.id, code: shortLinks.code, label: shortLinks.label, kind: shortLinks.kind, active: shortLinks.active })
    .from(shortLinks)
    .where(and(eq(shortLinks.restaurantId, restaurantId), isNull(shortLinks.deletedAt)))
    .orderBy(asc(shortLinks.kind), asc(shortLinks.code));
  if (!links.length) {
    return { links: [], total: 0, previous: 0, daily: fillDaily([], range), heat: [] as HeatRow[] };
  }
  const ids = links.map((l) => l.id);
  // Uses link_scans_link_time_idx (link_id, scanned_at).
  const inCurrent = and(inArray(linkScans.linkId, ids), gte(linkScans.scannedAt, range.from), lt(linkScans.scannedAt, range.to));
  const day = localDay(linkScans.scannedAt);
  const heat = heatCols(linkScans.scannedAt);
  const [perLink, daily, heatRows] = await Promise.all([
    db
      .select({
        linkId: linkScans.linkId,
        current: sql<number>`count(*) filter (where ${linkScans.scannedAt} >= ${ts(range.from)})`.mapWith(Number),
        previous: sql<number>`count(*) filter (where ${linkScans.scannedAt} < ${ts(range.from)})`.mapWith(Number),
      })
      .from(linkScans)
      .where(and(inArray(linkScans.linkId, ids), gte(linkScans.scannedAt, range.prevFrom), lt(linkScans.scannedAt, range.to)))
      .groupBy(linkScans.linkId),
    db.select({ day, n: sql<number>`count(*)`.mapWith(Number) }).from(linkScans).where(inCurrent).groupBy(day),
    db
      .select({ ...heat, n: sql<number>`count(*)`.mapWith(Number) })
      .from(linkScans)
      .where(inCurrent)
      .groupBy(heat.dow, heat.hour),
  ]);
  const byId = new Map(perLink.map((r) => [r.linkId, r]));
  const rows = links
    .map((l) => ({ ...l, current: byId.get(l.id)?.current ?? 0, previous: byId.get(l.id)?.previous ?? 0 }))
    .sort((a, b) => b.current - a.current || a.code.localeCompare(b.code));
  return {
    links: rows,
    total: rows.reduce((s, r) => s + r.current, 0),
    previous: rows.reduce((s, r) => s + r.previous, 0),
    daily: fillDaily(daily, range),
    heat: heatRows as HeatRow[],
  };
}

export type RestaurantScanStats = Awaited<ReturnType<typeof scanStatsForRestaurant>>;

/* Orders -------------------------------------------------------------------- */

const statusIn = (statuses: readonly string[]) =>
  sql`${menuOrders.status} in (${sql.join(statuses.map((s) => sql`${s}`), sql`, `)})`;

export type OrderPeriodSummary = {
  orders: number;
  revenueOrders: number;
  revenueMillimes: number;
  rejected: number;
  cancelled: number;
  dineInOrders: number;
  dineInMillimes: number;
  takeawayOrders: number;
  takeawayMillimes: number;
  /** Median seconds pending → accepted (staff decisions only), null without data. */
  medianAcceptSeconds: number | null;
  /** Median seconds accepted → ready, null without data. */
  medianReadySeconds: number | null;
};

const emptySummary = (): OrderPeriodSummary => ({
  orders: 0, revenueOrders: 0, revenueMillimes: 0, rejected: 0, cancelled: 0, dineInOrders: 0, dineInMillimes: 0,
  takeawayOrders: 0, takeawayMillimes: 0, medianAcceptSeconds: null, medianReadySeconds: null,
});

/**
 * Order KPIs for the current and previous period, bucketed by createdAt (when the
 * diner placed the order). Revenue = REVENUE_STATUSES (accepted … served).
 * Range scans use menu_orders_restaurant_created_idx (restaurant_id, created_at).
 */
export async function orderStatsForRestaurant(restaurantId: string, range: StatsRange) {
  const o = menuOrders;
  const revenue = statusIn(REVENUE_STATUSES);
  const bucket = sql<"cur" | "prev">`case when ${o.createdAt} >= ${ts(range.from)} then 'cur' else 'prev' end`;
  const inBoth = and(eq(o.restaurantId, restaurantId), gte(o.createdAt, range.prevFrom), lt(o.createdAt, range.to));
  const inCurrent = and(eq(o.restaurantId, restaurantId), gte(o.createdAt, range.from), lt(o.createdAt, range.to));
  const acceptSecs = sql`extract(epoch from (${o.acceptedAt} - ${o.createdAt}))`;
  const readySecs = sql`extract(epoch from (${o.readyAt} - ${o.acceptedAt}))`;
  const day = localDay(o.createdAt);
  const heat = heatCols(o.createdAt);
  const itemKey = sql<string>`coalesce(${menuOrderItems.menuItemId}::text, 'name:' || ${menuOrderItems.name})`;

  const [summaryRows, dailyRows, heatRows, itemRows, serviceRows] = await Promise.all([
    db
      .select({
        bucket,
        orders: sql<number>`count(*)`.mapWith(Number),
        revenueOrders: sql<number>`count(*) filter (where ${revenue})`.mapWith(Number),
        revenueMillimes: num(sql`sum(${o.totalMillimes}) filter (where ${revenue})`),
        rejected: sql<number>`count(*) filter (where ${o.status} = 'rejected')`.mapWith(Number),
        cancelled: sql<number>`count(*) filter (where ${o.status} = 'cancelled')`.mapWith(Number),
        dineInOrders: sql<number>`count(*) filter (where ${revenue} and ${o.kind} = 'dine_in')`.mapWith(Number),
        dineInMillimes: num(sql`sum(${o.totalMillimes}) filter (where ${revenue} and ${o.kind} = 'dine_in')`),
        takeawayOrders: sql<number>`count(*) filter (where ${revenue} and ${o.kind} = 'takeaway')`.mapWith(Number),
        takeawayMillimes: num(sql`sum(${o.totalMillimes}) filter (where ${revenue} and ${o.kind} = 'takeaway')`),
        medianAcceptSeconds: nullableNum(
          sql`percentile_cont(0.5) within group (order by ${acceptSecs}) filter (where ${o.acceptedAt} is not null and ${acceptSecs} >= ${MIN_HUMAN_ACCEPT_SECONDS})`,
        ),
        medianReadySeconds: nullableNum(
          sql`percentile_cont(0.5) within group (order by ${readySecs}) filter (where ${o.acceptedAt} is not null and ${o.readyAt} is not null and ${o.readyAt} >= ${o.acceptedAt})`,
        ),
      })
      .from(o)
      .where(inBoth)
      // Positional: the bucket expression carries a bind parameter.
      .groupBy(sql`1`),
    db
      .select({
        day,
        n: sql<number>`count(*) filter (where ${revenue})`.mapWith(Number),
        millimes: num(sql`sum(${o.totalMillimes}) filter (where ${revenue})`),
      })
      .from(o)
      .where(inCurrent)
      .groupBy(day),
    // Demand heatmap: every order placed (even if later rejected) shows when diners order.
    db.select({ ...heat, n: sql<number>`count(*)`.mapWith(Number) }).from(o).where(inCurrent).groupBy(heat.dow, heat.hour),
    db
      .select({
        key: itemKey,
        name: sql<string>`mode() within group (order by ${menuOrderItems.name})`,
        quantity: num(sql`sum(${menuOrderItems.quantity})`),
        millimes: num(sql`sum(${menuOrderItems.priceMillimes} * ${menuOrderItems.quantity})`),
      })
      .from(menuOrderItems)
      .innerJoin(o, eq(o.id, menuOrderItems.orderId))
      .where(and(inCurrent, revenue))
      .groupBy(itemKey),
    db
      .select({
        bucket: sql<"cur" | "prev">`case when ${serviceRequests.createdAt} >= ${ts(range.from)} then 'cur' else 'prev' end`,
        waiter: sql<number>`count(*) filter (where ${serviceRequests.kind} = 'waiter')`.mapWith(Number),
        bill: sql<number>`count(*) filter (where ${serviceRequests.kind} = 'bill')`.mapWith(Number),
      })
      .from(serviceRequests)
      .where(and(eq(serviceRequests.restaurantId, restaurantId), gte(serviceRequests.createdAt, range.prevFrom), lt(serviceRequests.createdAt, range.to)))
      .groupBy(sql`1`),
  ]);

  const pick = (b: "cur" | "prev"): OrderPeriodSummary => {
    const row = summaryRows.find((r) => r.bucket === b);
    if (!row) return emptySummary();
    const { bucket: _b, ...rest } = row;
    void _b;
    return rest;
  };
  const service = (b: "cur" | "prev") => {
    const row = serviceRows.find((r) => r.bucket === b);
    return { waiter: row?.waiter ?? 0, bill: row?.bill ?? 0 };
  };
  const revenueByDay = new Map(dailyRows.map((r) => [r.day, r.millimes]));
  const daily = fillDaily(dailyRows, range).map((d) => ({ ...d, millimes: revenueByDay.get(d.day) ?? 0 }));
  const items = itemRows.map((r) => ({ key: r.key, name: r.name, quantity: r.quantity, millimes: r.millimes }));
  return {
    current: pick("cur"),
    previous: pick("prev"),
    daily,
    heat: heatRows as HeatRow[],
    topByQuantity: [...items].sort((a, b) => b.quantity - a.quantity || b.millimes - a.millimes).slice(0, 10),
    topByRevenue: [...items].sort((a, b) => b.millimes - a.millimes || b.quantity - a.quantity).slice(0, 10),
    service: { current: service("cur"), previous: service("prev") },
  };
}

export type RestaurantOrderStats = Awaited<ReturnType<typeof orderStatsForRestaurant>>;
