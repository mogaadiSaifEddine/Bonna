"use server";

import { and, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  menuCategories,
  menuItems,
  menuOrderComments,
  menuOrderItems,
  menuOrders,
  menus,
  restaurants,
  serviceRequests,
  tableSessions,
  restaurantTables,
} from "@/db/schema";
import { menuLocales } from "@/i18n/routing";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { hashIp, rateLimit, rateLimitAction } from "@/lib/rate-limit";
import {
  ORDER_LIMITS,
  checkCartShape,
  checkTransition,
  isFinalStatus,
  isStaleTab,
  isValidTableToken,
  resolveItemPrice,
  STATUS_TIMESTAMP,
  sumTotal,
  tunisMinutes,
  type MenuOrderStatus,
} from "@/lib/menu-orders";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { normalizeTnPhone } from "@/lib/whatsapp";
import { cleanText } from "@/lib/validation";
import { isOnline } from "@/lib/subscription";
import { restaurantViewAccess, currentSubscription, subState } from "@/server/menus";
import { itemNames, orderingSettings, tableByToken } from "@/server/menu-orders";
import { notifyAfterResponse, pushNewOrder, pushServiceRequest } from "@/server/order-alerts";
import { OPTION_LIMITS, priceWithOptions } from "@/lib/menu-options";
import { loadOptionGroups } from "@/server/menu-options";

export type PlaceResult =
  | { ok: true; orderId: string; seq: number }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; unavailableIds?: string[] };

export type ActionOk = { ok: true } | { ok: false; error: string };

/* -------------------------------------------------------------------------- */
/* Public: place an order                                                      */
/* -------------------------------------------------------------------------- */

const lineSchema = z.object({
  menuItemId: z.uuid(),
  quantity: z.number().int().min(1).max(ORDER_LIMITS.maxQuantityPerLine),
  note: cleanText(200).optional(),
  /** Chosen option ids; validated against the item's groups below. */
  optionIds: z.array(z.uuid()).max(OPTION_LIMITS.maxGroups * OPTION_LIMITS.maxOptionsPerGroup).optional().default([]),
});

const placeSchema = z.object({
  slug: z.string().min(1).max(100),
  kind: z.enum(["dine_in", "takeaway"]),
  token: z.string().max(64).nullish(),
  lines: z.array(lineSchema).max(ORDER_LIMITS.maxLinesPerOrder + 1),
  customerName: cleanText(80).optional(),
  customerPhone: z.string().max(30).optional(),
  pickupAt: z.iso.datetime().optional(),
  note: cleanText(300).optional(),
  locale: z.enum(menuLocales),
  idempotencyKey: z.string().min(8).max(80),
  /** Honeypot: humans leave this empty. */
  website: z.string().optional(),
});

export async function placeOrder(input: unknown): Promise<PlaceResult> {
  const parsed = placeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const data = parsed.data;
  if (data.website) return { ok: false, error: "validation" };

  const shape = checkCartShape(data.lines);
  if (shape) return { ok: false, error: shape };

  const ip = await rateLimitAction("order-ip", 30, 3600);
  if (!ip.ok) return { ok: false, error: "rate_limited" };

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(and(eq(restaurants.slug, data.slug), isNull(restaurants.deletedAt)))
    .limit(1);
  if (!restaurant) return { ok: false, error: "not_found" };

  const subscription = await currentSubscription(restaurant.id);
  const plan = subscription?.plan ?? "basic";
  if (!PLAN_FEATURES[plan].ordering || !isOnline(subState(subscription))) return { ok: false, error: "ordering_unavailable" };

  const settings = orderingSettings(restaurant);
  if (!settings.enabled) return { ok: false, error: "ordering_disabled" };
  if (settings.paused) return { ok: false, error: "paused" };

  const [menu] = await db.select().from(menus).where(eq(menus.restaurantId, restaurant.id)).limit(1);
  if (!menu || !menu.published) return { ok: false, error: "ordering_unavailable" };

  // Channel checks: dine-in needs a valid table token; takeaway needs a name and phone.
  let tableId: string | null = null;
  let tableLabel: string | null = null;
  const fieldErrors: Record<string, string> = {};
  if (data.kind === "dine_in") {
    if (!settings.dineIn) return { ok: false, error: "dine_in_disabled" };
    if (!data.token || !isValidTableToken(data.token)) return { ok: false, error: "invalid_table" };
    const table = await tableByToken(restaurant.id, data.token);
    if (!table) return { ok: false, error: "invalid_table" };
    tableId = table.id;
    tableLabel = table.label;
  } else {
    if (!settings.takeaway) return { ok: false, error: "takeaway_disabled" };
    if (!data.customerName?.trim()) fieldErrors.customerName = "required";
    const phone = data.customerPhone ? normalizeTnPhone(data.customerPhone) : null;
    if (!phone) fieldErrors.customerPhone = "invalid_phone";
    if (data.pickupAt) {
      const at = new Date(data.pickupAt).getTime();
      if (at < Date.now() - 60_000 || at > Date.now() + 2 * 86400_000) fieldErrors.pickupAt = "invalid_pickup";
    }
    if (Object.keys(fieldErrors).length) return { ok: false, error: "validation", fieldErrors };
  }

  // Per-table and per-phone limits (in addition to the per-IP limit).
  if (tableId && data.token) {
    const t = await rateLimit("order-table", hashIp(data.token), 60, 3600);
    if (!t.ok) return { ok: false, error: "rate_limited" };
  }
  if (data.kind === "takeaway" && data.customerPhone) {
    const p = await rateLimit("order-phone", hashIp(normalizeTnPhone(data.customerPhone) ?? data.customerPhone), 10, 3600);
    if (!p.ok) return { ok: false, error: "rate_limited" };
  }

  // Idempotent resubmit: same key returns the same order.
  const [existing] = await db
    .select({ id: menuOrders.id, seq: menuOrders.seq })
    .from(menuOrders)
    .where(and(eq(menuOrders.restaurantId, restaurant.id), eq(menuOrders.idempotencyKey, data.idempotencyKey)))
    .limit(1);
  if (existing) return { ok: true, orderId: existing.id, seq: existing.seq };

  // Prices and availability come from the database, never from the client.
  const ids = [...new Set(data.lines.map((l) => l.menuItemId))];
  const rows = await db
    .select({ item: menuItems, catActive: menuCategories.active })
    .from(menuItems)
    .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
    .where(and(eq(menuCategories.menuId, menu.id), inArray(menuItems.id, ids), isNull(menuItems.deletedAt)));
  const now = new Date();
  const nowMin = tunisMinutes(now);
  const byId = new Map(rows.map((r) => [r.item.id, r]));
  const groupsByItem = await loadOptionGroups(rows.map((r) => r.item.id));
  const unavailableIds: string[] = [];
  const optionErrorIds: string[] = [];
  const priced = data.lines.map((l) => {
    const row = byId.get(l.menuItemId);
    const it = row?.item;
    const available = !!row && row.catActive && it!.available && (!it!.unavailableUntil || it!.unavailableUntil <= now);
    const price = available
      ? resolveItemPrice(
          { regular: it!.priceMillimes, lunch: it!.priceLunchMillimes, dinner: it!.priceDinnerMillimes },
          {
            lunch: { start: menu.lunchStart, end: menu.lunchEnd },
            dinner: { start: menu.dinnerStart, end: menu.dinnerEnd },
          },
          { timePrices: PLAN_FEATURES[plan].timePrices, nowMin },
        )
      : null;
    // Unit price = item price (time pricing as above) + deltas of the chosen options.
    const line = priceWithOptions(price, groupsByItem.get(l.menuItemId) ?? [], l.optionIds, data.locale);
    if (!line.ok) {
      (line.error === "item_unavailable" ? unavailableIds : optionErrorIds).push(l.menuItemId);
      return { ...l, priceMillimes: 0, options: [] };
    }
    return { ...l, priceMillimes: line.unitMillimes, options: line.options };
  });
  if (unavailableIds.length) return { ok: false, error: "item_unavailable", unavailableIds: [...new Set(unavailableIds)] };
  if (optionErrorIds.length) return { ok: false, error: "options_changed", unavailableIds: [...new Set(optionErrorIds)] };

  const total = sumTotal(priced);
  if (!total.ok) return { ok: false, error: "amount_too_large" };

  const names = await itemNames(ids, data.locale);
  const initialStatus: MenuOrderStatus = settings.requireAcceptance ? "pending" : "accepted";

  try {
    const orderId = await db.transaction(async (tx) => {
      // Serialises order writes per restaurant (tab creation and sequence numbers).
      await tx.execute(sql`select 1 from restaurants where id = ${restaurant.id} for update`);

      const [again] = await tx
        .select({ id: menuOrders.id })
        .from(menuOrders)
        .where(and(eq(menuOrders.restaurantId, restaurant.id), eq(menuOrders.idempotencyKey, data.idempotencyKey)))
        .limit(1);
      if (again) return { id: again.id, seq: -1 };

      let sessionId: string | null = null;
      if (tableId) {
        const [open] = await tx
          .select()
          .from(tableSessions)
          .where(and(eq(tableSessions.tableId, tableId), eq(tableSessions.status, "open")))
          .limit(1);
        if (open && !isStaleTab(open.openedAt, now)) {
          sessionId = open.id;
        } else {
          // A stale tab (> 12 h) is closed automatically; the new order opens a fresh tab.
          if (open) {
            await tx
              .update(tableSessions)
              .set({ status: "closed", closedAt: now, paymentMethod: "auto" })
              .where(eq(tableSessions.id, open.id));
          }
          const [created] = await tx.insert(tableSessions).values({ restaurantId: restaurant.id, tableId }).returning({ id: tableSessions.id });
          sessionId = created.id;
        }
      }

      const [{ next }] = await tx
        .select({ next: max(menuOrders.seq) })
        .from(menuOrders)
        .where(eq(menuOrders.restaurantId, restaurant.id));
      const seq = (next ?? 0) + 1;

      const [order] = await tx
        .insert(menuOrders)
        .values({
          restaurantId: restaurant.id,
          seq,
          kind: data.kind,
          tableId,
          sessionId,
          status: initialStatus,
          customerName: data.kind === "takeaway" ? data.customerName?.trim() ?? null : null,
          customerPhone: data.kind === "takeaway" ? normalizeTnPhone(data.customerPhone ?? "") : null,
          pickupAt: data.kind === "takeaway" && data.pickupAt ? new Date(data.pickupAt) : null,
          note: data.note || null,
          locale: data.locale,
          totalMillimes: total.total,
          idempotencyKey: data.idempotencyKey,
          acceptedAt: initialStatus === "accepted" ? now : null,
        })
        .returning({ id: menuOrders.id, seq: menuOrders.seq });

      await tx.insert(menuOrderItems).values(
        priced.map((l) => ({
          orderId: order.id,
          menuItemId: l.menuItemId,
          name: names.get(l.menuItemId) ?? "—",
          priceMillimes: l.priceMillimes,
          quantity: l.quantity,
          note: l.note || null,
          options: l.options,
        })),
      );
      return { id: order.id, seq: order.seq };
    });
    if (orderId.seq > 0) {
      // Web push to opted-in board devices, after the diner already has the response.
      const placed = { seq: orderId.seq, kind: data.kind, tableLabel, itemCount: priced.reduce((n, l) => n + l.quantity, 0), totalMillimes: total.total };
      notifyAfterResponse("push-new-order", () => pushNewOrder(restaurant.id, placed));
    }
    return { ok: true, orderId: orderId.id, seq: orderId.seq };
  } catch (e) {
    console.error("placeOrder failed", e);
    return { ok: false, error: "generic" };
  }
}

/* -------------------------------------------------------------------------- */
/* Public: service requests (call waiter / ask for the bill)                   */
/* -------------------------------------------------------------------------- */

export async function requestService(input: { slug: string; token: string; kind: "waiter" | "bill" }): Promise<ActionOk> {
  const parsed = z.object({ slug: z.string().min(1).max(100), token: z.string().max(64), kind: z.enum(["waiter", "bill"]) }).safeParse(input);
  if (!parsed.success || !isValidTableToken(parsed.data.token)) return { ok: false, error: "invalid" };
  const { slug, token, kind } = parsed.data;

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(and(eq(restaurants.slug, slug), isNull(restaurants.deletedAt)))
    .limit(1);
  if (!restaurant) return { ok: false, error: "not_found" };
  const subscription = await currentSubscription(restaurant.id);
  if (!PLAN_FEATURES[subscription?.plan ?? "basic"].ordering || !isOnline(subState(subscription))) return { ok: false, error: "ordering_unavailable" };
  if (!orderingSettings(restaurant).enabled) return { ok: false, error: "ordering_disabled" };

  const table = await tableByToken(restaurant.id, token);
  if (!table) return { ok: false, error: "invalid_table" };

  const limit = await rateLimit("service", hashIp(token), 20, 600);
  if (!limit.ok) return { ok: false, error: "rate_limited" };

  const [open] = await db
    .select({ id: tableSessions.id })
    .from(tableSessions)
    .where(and(eq(tableSessions.tableId, table.id), eq(tableSessions.status, "open")))
    .limit(1);

  // One open request per table and kind.
  const [dup] = await db
    .select({ id: serviceRequests.id })
    .from(serviceRequests)
    .where(and(eq(serviceRequests.tableId, table.id), eq(serviceRequests.kind, kind), eq(serviceRequests.status, "open")))
    .limit(1);
  if (dup) return { ok: true };

  await db.insert(serviceRequests).values({ restaurantId: restaurant.id, tableId: table.id, sessionId: open?.id ?? null, kind });
  notifyAfterResponse("push-service-request", () => pushServiceRequest(restaurant.id, { kind, tableLabel: table.label }));
  return { ok: true };
}

export async function addOrderComment(input: { slug: string; orderId: string; body: string }): Promise<ActionOk> {
  const parsed = z.object({ slug: z.string().min(1).max(100), orderId: z.uuid(), body: cleanText(300) }).safeParse(input);
  if (!parsed.success || !parsed.data.body) return { ok: false, error: "validation" };
  const { slug, orderId, body } = parsed.data;

  const ip = await rateLimitAction("order-comment-ip", 30, 3600);
  if (!ip.ok) return { ok: false, error: "rate_limited" };

  const [row] = await db
    .select({ restaurantId: menuOrders.restaurantId, status: menuOrders.status, slug: restaurants.slug })
    .from(menuOrders)
    .innerJoin(restaurants, eq(restaurants.id, menuOrders.restaurantId))
    .where(eq(menuOrders.id, orderId))
    .limit(1);
  if (!row || row.slug !== slug) return { ok: false, error: "not_found" };
  if (isFinalStatus(row.status as MenuOrderStatus)) return { ok: false, error: "closed" };

  const perOrder = await rateLimit("order-comment", hashIp(orderId), 20, 3600);
  if (!perOrder.ok) return { ok: false, error: "rate_limited" };

  await db.insert(menuOrderComments).values({ orderId, restaurantId: row.restaurantId, body });
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Staff: board, tabs, requests                                                */
/* -------------------------------------------------------------------------- */

async function staffRestaurant(restaurantId: unknown) {
  if (!z.uuid().safeParse(restaurantId).success) throw new AuthError("forbidden");
  const user = await getCurrentUser();
  if (!user) throw new AuthError("unauthenticated");
  const restaurant = await restaurantViewAccess(user, restaurantId as string);
  if (!restaurant) throw new AuthError("forbidden");
  return { user, restaurant };
}

/** Runs a staff write, mapping auth failures to error codes. */
async function staffWrite(restaurantId: unknown, fn: (ctx: { user: { id: string }; restaurant: typeof restaurants.$inferSelect }) => Promise<ActionOk>): Promise<ActionOk> {
  try {
    const ctx = await staffRestaurant(restaurantId);
    return await fn(ctx);
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

export async function setOrderStatus(input: { restaurantId: string; orderId: string; to: MenuOrderStatus; reason?: string | null }): Promise<ActionOk> {
  return staffWrite(input.restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(input.orderId).success) return { ok: false, error: "validation" };
    const [order] = await db
      .select({ id: menuOrders.id, status: menuOrders.status })
      .from(menuOrders)
      .where(and(eq(menuOrders.id, input.orderId), eq(menuOrders.restaurantId, restaurant.id)))
      .limit(1);
    if (!order) return { ok: false, error: "not_found" };
    const from = order.status as MenuOrderStatus;
    const reason = input.reason?.trim() || null;
    const check = checkTransition(from, input.to, reason);
    if (!check.ok) return { ok: false, error: check.error };

    const stamp = STATUS_TIMESTAMP[input.to];
    const updated = await db
      .update(menuOrders)
      .set({
        status: input.to,
        ...(stamp ? { [stamp]: new Date() } : {}),
        ...(input.to === "rejected" ? { rejectReason: reason } : {}),
        ...(input.to === "cancelled" ? { cancelReason: reason } : {}),
      })
      .where(and(eq(menuOrders.id, order.id), eq(menuOrders.status, from)))
      .returning({ id: menuOrders.id });
    // Compare-and-set: another staff member may have changed the order meanwhile.
    if (updated.length === 0) return { ok: false, error: "conflict" };
    return { ok: true };
  });
}

export async function closeTab(input: { restaurantId: string; sessionId: string; method: "cash" | "card" | "other" }): Promise<ActionOk> {
  return staffWrite(input.restaurantId, async ({ user, restaurant }) => {
    if (!z.uuid().safeParse(input.sessionId).success || !["cash", "card", "other"].includes(input.method)) return { ok: false, error: "validation" };
    const closed = await db
      .update(tableSessions)
      .set({ status: "closed", closedAt: new Date(), paymentMethod: input.method, closedByUserId: user.id })
      .where(and(eq(tableSessions.id, input.sessionId), eq(tableSessions.restaurantId, restaurant.id), eq(tableSessions.status, "open")))
      .returning({ id: tableSessions.id });
    if (closed.length === 0) return { ok: false, error: "not_open" };
    await db
      .update(serviceRequests)
      .set({ status: "done", doneAt: new Date() })
      .where(and(eq(serviceRequests.sessionId, input.sessionId), eq(serviceRequests.status, "open")));
    return { ok: true };
  });
}

export async function moveTab(input: { restaurantId: string; sessionId: string; toTableId: string }): Promise<ActionOk> {
  return staffWrite(input.restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(input.sessionId).success || !z.uuid().safeParse(input.toTableId).success) return { ok: false, error: "validation" };
    return db.transaction(async (tx) => {
      await tx.execute(sql`select 1 from restaurants where id = ${restaurant.id} for update`);
      const [session] = await tx
        .select()
        .from(tableSessions)
        .where(and(eq(tableSessions.id, input.sessionId), eq(tableSessions.restaurantId, restaurant.id), eq(tableSessions.status, "open")))
        .limit(1);
      if (!session) return { ok: false, error: "not_open" } as ActionOk;
      if (session.tableId === input.toTableId) return { ok: true } as ActionOk;
      const [target] = await tx
        .select({ id: restaurantTables.id })
        .from(restaurantTables)
        .where(and(eq(restaurantTables.id, input.toTableId), eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.active, true), isNull(restaurantTables.deletedAt)))
        .limit(1);
      if (!target) return { ok: false, error: "invalid_table" } as ActionOk;
      const [busy] = await tx
        .select({ id: tableSessions.id })
        .from(tableSessions)
        .where(and(eq(tableSessions.tableId, input.toTableId), eq(tableSessions.status, "open")))
        .limit(1);
      if (busy) return { ok: false, error: "table_busy" } as ActionOk;

      await tx.update(tableSessions).set({ tableId: input.toTableId }).where(eq(tableSessions.id, session.id));
      await tx.update(menuOrders).set({ tableId: input.toTableId }).where(eq(menuOrders.sessionId, session.id));
      await tx.update(serviceRequests).set({ tableId: input.toTableId }).where(and(eq(serviceRequests.sessionId, session.id), eq(serviceRequests.status, "open")));
      return { ok: true } as ActionOk;
    });
  });
}

export async function resolveService(input: { restaurantId: string; requestId: string }): Promise<ActionOk> {
  return staffWrite(input.restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(input.requestId).success) return { ok: false, error: "validation" };
    await db
      .update(serviceRequests)
      .set({ status: "done", doneAt: new Date() })
      .where(and(eq(serviceRequests.id, input.requestId), eq(serviceRequests.restaurantId, restaurant.id)));
    return { ok: true };
  });
}

