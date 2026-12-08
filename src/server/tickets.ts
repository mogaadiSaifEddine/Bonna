import "server-only";
import { and, asc, eq, gte, inArray, lt, notInArray, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { menuOrderComments, menuOrderItems, menuOrders, restaurantTables, tableSessions } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import type { ExportLabels, ExportOrder, DateRange } from "@/lib/orders-csv";
import { isPrintPaper, PRINT_PAPERS, type PrintPaper, type TicketLabels, type TicketLine } from "@/lib/tickets";
import { itemNames } from "@/server/menu-orders";
import { can } from "@/lib/team";
import type { Restaurant } from "@/server/menus";
import { restaurantOpsRole } from "@/server/team";

export const TICKET_LOCALES = ["fr", "ar", "en"] as const;
export type TicketLocale = (typeof TICKET_LOCALES)[number];
export const ticketLocale = (v: unknown): TicketLocale => (TICKET_LOCALES as readonly unknown[]).includes(v) ? (v as TicketLocale) : "fr";

/**
 * The single access check for tickets and the orders export: anyone who can use
 * the restaurant's orders board (Bonna staff, the owner, active team members).
 */
export async function ticketAccess(user: SessionUser | null, restaurantId: string): Promise<Restaurant | null> {
  if (!user || !/^[0-9a-f-]{36}$/i.test(restaurantId)) return null;
  const access = await restaurantOpsRole(user, restaurantId);
  return access && can(access.role, "board") ? access.restaurant : null;
}

/** Item names in the staff language when the menu item still exists, else the order-time snapshot. */
async function localizedLines(
  rows: { menuItemId: string | null; name: string; priceMillimes: number; quantity: number; note: string | null }[],
  locale: string,
): Promise<TicketLine[]> {
  const ids = [...new Set(rows.map((r) => r.menuItemId).filter((x): x is string => !!x))];
  const names = await itemNames(ids, locale);
  return rows.map((r) => ({
    name: (r.menuItemId && names.get(r.menuItemId)) || r.name,
    quantity: r.quantity,
    unitMillimes: r.priceMillimes,
    note: r.note,
  }));
}

const itemsOf = (orderIds: string[]) =>
  orderIds.length
    ? db
        .select({ orderId: menuOrderItems.orderId, menuItemId: menuOrderItems.menuItemId, name: menuOrderItems.name, priceMillimes: menuOrderItems.priceMillimes, quantity: menuOrderItems.quantity, note: menuOrderItems.note })
        .from(menuOrderItems)
        .where(inArray(menuOrderItems.orderId, orderIds))
        .orderBy(asc(menuOrderItems.id))
    : Promise.resolve([]);

/** One order of this restaurant, with its lines, or null (also when it belongs to another restaurant). */
export async function orderTicketData(restaurantId: string, orderId: string, locale: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const [row] = await db
    .select({ o: menuOrders, tableLabel: restaurantTables.label })
    .from(menuOrders)
    .leftJoin(restaurantTables, eq(restaurantTables.id, menuOrders.tableId))
    .where(and(eq(menuOrders.id, orderId), eq(menuOrders.restaurantId, restaurantId)))
    .limit(1);
  if (!row) return null;
  const [items, comments] = await Promise.all([
    itemsOf([orderId]),
    db.select({ body: menuOrderComments.body }).from(menuOrderComments).where(eq(menuOrderComments.orderId, orderId)).orderBy(asc(menuOrderComments.createdAt)),
  ]);
  return { order: row.o, tableLabel: row.tableLabel ?? null, lines: await localizedLines(items, locale), comments: comments.map((c) => c.body) };
}

/** A table tab (open or closed) of this restaurant with every order that counts toward the bill. */
export async function tabTicketData(restaurantId: string, sessionId: string, locale: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const [row] = await db
    .select({ s: tableSessions, tableLabel: restaurantTables.label })
    .from(tableSessions)
    .innerJoin(restaurantTables, eq(restaurantTables.id, tableSessions.tableId))
    .where(and(eq(tableSessions.id, sessionId), eq(tableSessions.restaurantId, restaurantId)))
    .limit(1);
  if (!row) return null;
  const orders = await db
    .select({ id: menuOrders.id, seq: menuOrders.seq })
    .from(menuOrders)
    .where(and(eq(menuOrders.sessionId, sessionId), eq(menuOrders.restaurantId, restaurantId), notInArray(menuOrders.status, ["rejected", "cancelled"])))
    .orderBy(asc(menuOrders.createdAt));
  const items = await itemsOf(orders.map((o) => o.id));
  // Keep order sequence: lines of the first order first.
  const rank = new Map(orders.map((o, i) => [o.id, i]));
  items.sort((a, b) => (rank.get(a.orderId) ?? 0) - (rank.get(b.orderId) ?? 0));
  return { session: row.s, tableLabel: row.tableLabel, seqs: orders.map((o) => o.seq), lines: await localizedLines(items, locale) };
}

/** Orders created in [from, to] (inclusive Tunis dates), oldest first, for the bookkeeping CSV. */
export async function ordersForExport(restaurantId: string, range: DateRange, limit = 20_000): Promise<ExportOrder[]> {
  const rows = await db
    .select({ o: menuOrders, tableLabel: restaurantTables.label, paymentMethod: tableSessions.paymentMethod })
    .from(menuOrders)
    .leftJoin(restaurantTables, eq(restaurantTables.id, menuOrders.tableId))
    .leftJoin(tableSessions, eq(tableSessions.id, menuOrders.sessionId))
    .where(
      and(
        eq(menuOrders.restaurantId, restaurantId),
        gte(menuOrders.createdAt, sql`(${range.from}::date)::timestamp at time zone 'Africa/Tunis'`),
        lt(menuOrders.createdAt, sql`((${range.to}::date + 1))::timestamp at time zone 'Africa/Tunis'`),
      ),
    )
    .orderBy(asc(menuOrders.createdAt))
    .limit(limit);
  const items = await itemsOf(rows.map((r) => r.o.id));
  const byOrder = new Map<string, { name: string; quantity: number }[]>();
  for (const i of items) byOrder.set(i.orderId, [...(byOrder.get(i.orderId) ?? []), { name: i.name, quantity: i.quantity }]);
  return rows.map(({ o, tableLabel, paymentMethod }) => ({
    seq: o.seq,
    createdAt: o.createdAt,
    kind: o.kind,
    tableLabel: tableLabel ?? null,
    customerName: o.customerName,
    status: o.status,
    totalMillimes: o.totalMillimes,
    paymentMethod: paymentMethod ?? null,
    items: byOrder.get(o.id) ?? [],
  }));
}

/* ------------------------------- labels ---------------------------------- */

export async function ticketLabels(locale: TicketLocale): Promise<TicketLabels> {
  const t = await getTranslations({ locale, namespace: "tickets" });
  return {
    kitchenTitle: t("kitchenTitle"),
    cashierTitle: t("cashierTitle"),
    nonFiscal: t("nonFiscal"),
    nonFiscalHint: t("nonFiscalHint"),
    table: t("table"),
    takeaway: t("takeaway"),
    customer: t("customer"),
    phone: t("phone"),
    pickup: t("pickup"),
    orderedAt: t("orderedAt"),
    printedAt: t("printedAt"),
    note: t("note"),
    comments: t("comments"),
    total: t("total"),
    items: t("items"),
    payment: t("payment"),
    print: t("print"),
    close: t("close"),
    paper: t("paper"),
    paperA4: t("paperA4"),
  };
}

export async function paymentLabel(locale: TicketLocale, method: string | null): Promise<string | null> {
  if (!method) return null;
  const t = await getTranslations({ locale, namespace: "tickets" });
  return method === "cash" || method === "card" || method === "other" || method === "auto" ? t(`methods.${method}`) : method;
}

export async function exportLabels(locale: TicketLocale): Promise<ExportLabels> {
  const t = await getTranslations({ locale, namespace: "tickets" });
  return {
    headers: [t("csv.order"), t("csv.date"), t("csv.time"), t("csv.kind"), t("csv.table"), t("csv.customer"), t("csv.items"), t("csv.total"), t("csv.status"), t("csv.payment")],
    kind: { dine_in: t("csv.dineIn"), takeaway: t("takeaway") },
    status: {
      pending: t("status.pending"),
      accepted: t("status.accepted"),
      preparing: t("status.preparing"),
      ready: t("status.ready"),
      served: t("status.served"),
      rejected: t("status.rejected"),
      cancelled: t("status.cancelled"),
    },
    payment: { cash: t("methods.cash"), card: t("methods.card"), other: t("methods.other"), auto: t("methods.auto") },
    totalRow: t("csv.totalRow"),
  };
}

/* ------------------------------- request ---------------------------------- */

/** Query of a ticket URL: ?paper=58|80|a4&print=1&locale=fr|ar|en (paper falls back to the restaurant setting). */
export function ticketQuery(request: Request, fallbackPaper: PrintPaper) {
  const url = new URL(request.url);
  const sp = url.searchParams;
  const paper = isPrintPaper(sp.get("paper")) ? (sp.get("paper") as PrintPaper) : fallbackPaper;
  const locale = ticketLocale(sp.get("locale"));
  const paperLinks = Object.fromEntries(
    PRINT_PAPERS.map((p) => {
      const next = new URLSearchParams(sp);
      next.set("paper", p);
      next.delete("print");
      return [p, `${url.pathname}?${next.toString()}`];
    }),
  ) as Record<PrintPaper, string>;
  return { paper, locale, autoPrint: sp.get("print") === "1", paperLinks, dir: locale === "ar" ? ("rtl" as const) : ("ltr" as const) };
}

export const htmlResponse = (html: string, status = 200) =>
  new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
