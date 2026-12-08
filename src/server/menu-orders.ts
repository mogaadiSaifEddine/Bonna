import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  menuItemTranslations,
  menuOrderComments,
  menuOrderItems,
  menuOrders,
  menus,
  restaurantTables,
  restaurants,
  serviceRequests,
  tableSessions,
  type MenuOrderItemOption,
  type RestaurantOrdering,
} from "@/db/schema";
import { isStaleTab } from "@/lib/menu-orders";

export const DEFAULT_ORDERING: RestaurantOrdering = {
  enabled: false,
  dineIn: true,
  takeaway: true,
  paused: false,
  requireAcceptance: true,
  prepMinutes: 15,
  selfService: false,
  tokenRotation: "off",
  tokenRotatedAt: null,
  printPaper: "80",
  autoPrintKitchen: false,
  kitchenTicketPrices: false,
  alertAfterMinutes: 2,
};

/** Stored settings merged over the defaults. */
export function orderingSettings(r: { ordering: RestaurantOrdering | null }): RestaurantOrdering {
  return { ...DEFAULT_ORDERING, ...(r.ordering ?? {}) };
}

/** Active (not final) order statuses shown on the staff board. */
export const BOARD_STATUSES = ["pending", "accepted", "preparing", "ready"] as const;

export type OrderComment = { id: string; body: string; createdAt: string };

export type BoardOrder = {
  id: string;
  seq: number;
  kind: "dine_in" | "takeaway";
  status: (typeof BOARD_STATUSES)[number];
  tableId: string | null;
  tableLabel: string | null;
  sessionId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  pickupAt: string | null;
  note: string | null;
  totalMillimes: number;
  createdAt: string;
  items: { name: string; quantity: number; note: string | null; options: MenuOrderItemOption[] }[];
  comments: OrderComment[];
};

export type BoardTab = {
  id: string;
  tableId: string;
  tableLabel: string;
  area: string | null;
  openedAt: string;
  stale: boolean;
  orderCount: number;
  totalMillimes: number;
  requests: { id: string; kind: "waiter" | "bill" }[];
};

export type BoardRequest = { id: string; kind: "waiter" | "bill"; tableId: string; tableLabel: string; createdAt: string };

export type Board = { orders: BoardOrder[]; tabs: BoardTab[]; requests: BoardRequest[]; serverTime: string };

const toComment = (c: { id: string; body: string; createdAt: Date }): OrderComment => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString() });

/** Everything the staff board and tabs view need, in one query round. */
export async function getBoard(restaurantId: string, now = new Date()): Promise<Board> {
  const [orderRows, sessionRows, requestRows] = await Promise.all([
    db
      .select({ o: menuOrders, tableLabel: restaurantTables.label })
      .from(menuOrders)
      .leftJoin(restaurantTables, eq(restaurantTables.id, menuOrders.tableId))
      .where(and(eq(menuOrders.restaurantId, restaurantId), inArray(menuOrders.status, [...BOARD_STATUSES])))
      .orderBy(asc(menuOrders.createdAt))
      .limit(300),
    db
      .select({ s: tableSessions, label: restaurantTables.label, area: restaurantTables.area })
      .from(tableSessions)
      .innerJoin(restaurantTables, eq(restaurantTables.id, tableSessions.tableId))
      .where(and(eq(tableSessions.restaurantId, restaurantId), eq(tableSessions.status, "open"))),
    db
      .select({ r: serviceRequests, label: restaurantTables.label })
      .from(serviceRequests)
      .innerJoin(restaurantTables, eq(restaurantTables.id, serviceRequests.tableId))
      .where(and(eq(serviceRequests.restaurantId, restaurantId), eq(serviceRequests.status, "open")))
      .orderBy(asc(serviceRequests.createdAt)),
  ]);

  const orderIds = orderRows.map((r) => r.o.id);
  const itemRows = orderIds.length
    ? await db.select().from(menuOrderItems).where(inArray(menuOrderItems.orderId, orderIds)).orderBy(asc(menuOrderItems.id))
    : [];
  const commentRows = orderIds.length
    ? await db.select().from(menuOrderComments).where(inArray(menuOrderComments.orderId, orderIds)).orderBy(asc(menuOrderComments.createdAt))
    : [];

  // Totals of every non-final order in an open tab (served orders still count toward the bill).
  const sessionIds = sessionRows.map((s) => s.s.id);
  const tabOrders = sessionIds.length
    ? await db
        .select({ sessionId: menuOrders.sessionId, total: menuOrders.totalMillimes, status: menuOrders.status })
        .from(menuOrders)
        .where(inArray(menuOrders.sessionId, sessionIds))
    : [];

  const orders: BoardOrder[] = orderRows.map(({ o, tableLabel }) => ({
    id: o.id,
    seq: o.seq,
    kind: o.kind,
    status: o.status as BoardOrder["status"],
    tableId: o.tableId,
    tableLabel: tableLabel ?? null,
    sessionId: o.sessionId,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    pickupAt: o.pickupAt?.toISOString() ?? null,
    note: o.note,
    totalMillimes: o.totalMillimes,
    createdAt: o.createdAt.toISOString(),
    items: itemRows.filter((i) => i.orderId === o.id).map((i) => ({ name: i.name, quantity: i.quantity, note: i.note, options: i.options ?? [] })),
    comments: commentRows.filter((c) => c.orderId === o.id).map(toComment),
  }));

  const tabs: BoardTab[] = sessionRows.map(({ s, label, area }) => {
    const mine = tabOrders.filter((o) => o.sessionId === s.id && o.status !== "rejected" && o.status !== "cancelled");
    return {
      id: s.id,
      tableId: s.tableId,
      tableLabel: label,
      area,
      openedAt: s.openedAt.toISOString(),
      stale: isStaleTab(s.openedAt, now),
      orderCount: mine.length,
      totalMillimes: mine.reduce((sum, o) => sum + o.total, 0),
      requests: requestRows.filter((r) => r.r.sessionId === s.id).map((r) => ({ id: r.r.id, kind: r.r.kind })),
    };
  });

  return {
    orders,
    tabs,
    requests: requestRows.map(({ r, label }) => ({ id: r.id, kind: r.kind, tableId: r.tableId, tableLabel: label, createdAt: r.createdAt.toISOString() })),
    serverTime: now.toISOString(),
  };
}

/** Tables with their open-tab state, for the Tables page. */
export async function listTables(restaurantId: string) {
  const rows = await db
    .select()
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, restaurantId), isNull(restaurantTables.deletedAt)))
    .orderBy(asc(restaurantTables.position), asc(restaurantTables.label));
  const open = rows.length
    ? await db
        .select({ tableId: tableSessions.tableId, id: tableSessions.id })
        .from(tableSessions)
        .where(and(eq(tableSessions.restaurantId, restaurantId), eq(tableSessions.status, "open")))
    : [];
  return rows.map((t) => ({ ...t, openTabId: open.find((o) => o.tableId === t.id)?.id ?? null }));
}

/** Active table for a QR token, scoped to a restaurant. */
export async function tableByToken(restaurantId: string, token: string) {
  const [t] = await db
    .select()
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, restaurantId), eq(restaurantTables.token, token), eq(restaurantTables.active, true), isNull(restaurantTables.deletedAt)))
    .limit(1);
  return t ?? null;
}

/** Public tracking view of one order. The caller must check the slug matches. */
export async function getOrderForDiner(orderId: string) {
  const [row] = await db
    .select({ o: menuOrders, slug: restaurants.slug, tableLabel: restaurantTables.label })
    .from(menuOrders)
    .innerJoin(restaurants, eq(restaurants.id, menuOrders.restaurantId))
    .leftJoin(restaurantTables, eq(restaurantTables.id, menuOrders.tableId))
    .where(eq(menuOrders.id, orderId))
    .limit(1);
  if (!row) return null;
  const items = await db
    .select({ name: menuOrderItems.name, quantity: menuOrderItems.quantity, priceMillimes: menuOrderItems.priceMillimes, note: menuOrderItems.note, options: menuOrderItems.options })
    .from(menuOrderItems)
    .where(eq(menuOrderItems.orderId, orderId))
    .orderBy(asc(menuOrderItems.id));
  const o = row.o;
  const comments = await db
    .select({ id: menuOrderComments.id, body: menuOrderComments.body, createdAt: menuOrderComments.createdAt })
    .from(menuOrderComments)
    .where(eq(menuOrderComments.orderId, orderId))
    .orderBy(asc(menuOrderComments.createdAt));
  return {
    comments: comments.map(toComment),
    id: o.id,
    slug: row.slug,
    seq: o.seq,
    kind: o.kind,
    status: o.status,
    tableLabel: row.tableLabel ?? null,
    tableId: o.tableId,
    sessionId: o.sessionId,
    totalMillimes: o.totalMillimes,
    locale: o.locale,
    pickupAt: o.pickupAt?.toISOString() ?? null,
    rejectReason: o.rejectReason,
    cancelReason: o.cancelReason,
    createdAt: o.createdAt.toISOString(),
    items,
  };
}

/** Restaurant-level ordering state for the public page (no-store API). */
export async function orderingStateForSlug(slug: string) {
  const [r] = await db.select().from(restaurants).where(and(eq(restaurants.slug, slug), isNull(restaurants.deletedAt))).limit(1);
  if (!r) return null;
  const [menu] = await db.select({ published: menus.published }).from(menus).where(eq(menus.restaurantId, r.id)).limit(1);
  return { restaurant: r, published: !!menu?.published, settings: orderingSettings(r) };
}

/** Name of a menu item in a locale, falling back to any translation. */
export async function itemNames(itemIds: string[], locale: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (itemIds.length === 0) return out;
  const rows = await db
    .select({ itemId: menuItemTranslations.itemId, locale: menuItemTranslations.locale, name: menuItemTranslations.name })
    .from(menuItemTranslations)
    .where(inArray(menuItemTranslations.itemId, itemIds));
  for (const id of itemIds) {
    const mine = rows.filter((r) => r.itemId === id);
    const pick = mine.find((r) => r.locale === locale) ?? mine.find((r) => r.locale === "fr") ?? mine[0];
    if (pick) out.set(id, pick.name);
  }
  return out;
}

