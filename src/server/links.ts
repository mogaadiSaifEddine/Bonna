import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, linkScans, restaurants, shortLinks } from "@/db/schema";
import { isStaff, type SessionUser } from "@/lib/auth/session";
import { shortBaseUrl } from "@/lib/env";

export type ShortLink = typeof shortLinks.$inferSelect;

export const shortUrl = (code: string) => `${shortBaseUrl()}/r/${code}`;

export async function getLinkByCode(code: string) {
  const [row] = await db
    .select()
    .from(shortLinks)
    .where(and(eq(shortLinks.code, code.toLowerCase()), isNull(shortLinks.deletedAt)))
    .limit(1);
  return row ?? null;
}

/** Staff: any link. Clients: links of their own restaurants (read-only). */
export async function linkViewAccess(user: SessionUser, linkId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(linkId)) return null;
  const [row] = await db
    .select({ link: shortLinks, ownerUserId: clients.userId, restaurantName: restaurants.name, restaurantId: restaurants.id })
    .from(shortLinks)
    .leftJoin(restaurants, eq(restaurants.id, shortLinks.restaurantId))
    .leftJoin(clients, eq(clients.id, restaurants.clientId))
    .where(and(eq(shortLinks.id, linkId), isNull(shortLinks.deletedAt)))
    .limit(1);
  if (!row) return null;
  if (isStaff(user) || (row.ownerUserId && row.ownerUserId === user.id)) return row;
  return null;
}

/** Links with scan counts (total, last 7 days). */
export async function listLinks(filter: { restaurantId?: string } = {}) {
  const rows = await db
    .select({ link: shortLinks, restaurantName: restaurants.name, restaurantSlug: restaurants.slug })
    .from(shortLinks)
    .leftJoin(restaurants, eq(restaurants.id, shortLinks.restaurantId))
    .where(and(isNull(shortLinks.deletedAt), filter.restaurantId ? eq(shortLinks.restaurantId, filter.restaurantId) : undefined))
    .orderBy(asc(restaurants.name), asc(shortLinks.kind), asc(shortLinks.code));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.link.id);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const counts = await db
    .select({
      linkId: linkScans.linkId,
      total: count(),
      week: sql<number>`count(*) filter (where ${linkScans.scannedAt} >= ${weekAgo})`.mapWith(Number),
    })
    .from(linkScans)
    .where(inArray(linkScans.linkId, ids))
    .groupBy(linkScans.linkId);
  const byId = new Map(counts.map((c) => [c.linkId, c]));
  return rows.map((r) => ({ ...r, total: byId.get(r.link.id)?.total ?? 0, week: byId.get(r.link.id)?.week ?? 0 }));
}

export type LinkRow = Awaited<ReturnType<typeof listLinks>>[number];

/** Scan statistics for one link or a set of links (restaurant overview). */
export async function scanStats(linkIds: string[], days = 30) {
  if (!linkIds.length) return { total: 0, period: 0, daily: [], devices: [], os: [], countries: [] };
  const since = new Date(Date.now() - days * 86_400_000);
  const where = and(inArray(linkScans.linkId, linkIds), gte(linkScans.scannedAt, since));
  const day = sql<string>`to_char(${linkScans.scannedAt} at time zone 'Africa/Tunis', 'YYYY-MM-DD')`;
  const group = (col: typeof linkScans.device | typeof linkScans.os | typeof linkScans.country) =>
    db.select({ key: col, n: count() }).from(linkScans).where(where).groupBy(col).orderBy(desc(count())).limit(8);
  const [[{ total }], daily, devices, os, countries] = await Promise.all([
    db.select({ total: count() }).from(linkScans).where(inArray(linkScans.linkId, linkIds)),
    db.select({ day, n: count() }).from(linkScans).where(where).groupBy(day).orderBy(day),
    group(linkScans.device),
    group(linkScans.os),
    group(linkScans.country),
  ]);
  // Fill missing days with zeros so the chart has a continuous axis.
  const map = new Map(daily.map((d) => [d.day, d.n]));
  const series: { day: string; n: number }[] = [];
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" });
  for (let i = days - 1; i >= 0; i--) {
    const d = fmt.format(new Date(Date.now() - i * 86_400_000));
    series.push({ day: d, n: map.get(d) ?? 0 });
  }
  return {
    total,
    period: series.reduce((s, d) => s + d.n, 0),
    daily: series,
    devices: devices.map((d) => ({ key: d.key ?? "?", n: d.n })),
    os: os.map((d) => ({ key: d.key ?? "?", n: d.n })),
    countries: countries.map((d) => ({ key: d.key ?? "?", n: d.n })),
  };
}

export type ScanStats = Awaited<ReturnType<typeof scanStats>>;

export async function scansThisWeek() {
  const [{ n }] = await db.select({ n: count() }).from(linkScans).where(gte(linkScans.scannedAt, new Date(Date.now() - 7 * 86_400_000)));
  return n;
}
