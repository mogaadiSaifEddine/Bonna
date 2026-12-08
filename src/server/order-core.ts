import "server-only";
import { and, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { db } from "@/db";
import { menuCategories, menuItems, menuOrderItems, menuOrders, tableSessions } from "@/db/schema";
import { isStaleTab, type CartLine, type MenuOrderStatus } from "@/lib/menu-orders";
import { priceCart, type PricingItem } from "@/lib/order-pricing";
import { PLAN_FEATURES, type MenuPlan } from "@/lib/menu-plans";
import { itemNames } from "@/server/menu-orders";
import { loadOptionGroups } from "@/server/menu-options";
import type { Menu, Restaurant } from "@/server/menus";

export type PlaceResult =
  /** `created` is false when an idempotent resubmit returned an existing order. */
  | { ok: true; orderId: string; seq: number; created?: boolean; totalMillimes?: number }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; unavailableIds?: string[] };

export type CreateOrderInput = {
  restaurant: Pick<Restaurant, "id">;
  menu: Pick<Menu, "id" | "lunchStart" | "lunchEnd" | "dinnerStart" | "dinnerEnd">;
  plan: MenuPlan;
  kind: "dine_in" | "takeaway";
  /** Already validated to belong to the restaurant (null for takeaway). */
  tableId: string | null;
  lines: (CartLine & { optionIds?: readonly string[] })[];
  customerName: string | null;
  customerPhone: string | null;
  pickupAt: Date | null;
  note: string | null;
  /** Locale of the item-name snapshot. */
  locale: string;
  idempotencyKey: string;
  status: Extract<MenuOrderStatus, "pending" | "accepted">;
  /** Team member / owner who entered the order; null for diner orders. */
  createdByUserId: string | null;
};

/** Menu items of this menu (deleted ones excluded), shaped for pricing. */
async function loadPricingItems(menuId: string, ids: string[]): Promise<PricingItem[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ item: menuItems, catActive: menuCategories.active })
    .from(menuItems)
    .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
    .where(and(eq(menuCategories.menuId, menuId), inArray(menuItems.id, ids), isNull(menuItems.deletedAt)));
  return rows.map(({ item, catActive }) => ({
    id: item.id,
    available: item.available,
    unavailableUntil: item.unavailableUntil,
    categoryActive: catActive,
    priceMillimes: item.priceMillimes,
    priceLunchMillimes: item.priceLunchMillimes,
    priceDinnerMillimes: item.priceDinnerMillimes,
  }));
}

/**
 * Shared core of diner and staff orders: idempotency, server-side price recompute,
 * tab (table session) attach / open / stale close, per-restaurant sequence and insert.
 * Callers do their own channel, plan and abuse checks before calling this.
 */
export async function createMenuOrder(input: CreateOrderInput): Promise<PlaceResult> {
  const restaurantId = input.restaurant.id;

  // Idempotent resubmit: same key returns the same order.
  const [existing] = await db
    .select({ id: menuOrders.id, seq: menuOrders.seq })
    .from(menuOrders)
    .where(and(eq(menuOrders.restaurantId, restaurantId), eq(menuOrders.idempotencyKey, input.idempotencyKey)))
    .limit(1);
  if (existing) return { ok: true, orderId: existing.id, seq: existing.seq, created: false };

  // Prices and availability come from the database, never from the client.
  const ids = [...new Set(input.lines.map((l) => l.menuItemId))];
  const now = new Date();
  const pricingItems = await loadPricingItems(input.menu.id, ids);
  const priced = priceCart(input.lines, pricingItems, {
    menu: input.menu,
    timePrices: PLAN_FEATURES[input.plan].timePrices,
    now,
    groups: await loadOptionGroups(pricingItems.map((i) => i.id)),
    locale: input.locale,
  });
  if (!priced.ok) return priced.error === "amount_too_large" ? { ok: false, error: priced.error } : { ok: false, error: priced.error, unavailableIds: priced.unavailableIds };

  const names = await itemNames(ids, input.locale);

  try {
    const created = await db.transaction(async (tx) => {
      // Serialises order writes per restaurant (tab creation and sequence numbers).
      await tx.execute(sql`select 1 from restaurants where id = ${restaurantId} for update`);

      const [again] = await tx
        .select({ id: menuOrders.id, seq: menuOrders.seq })
        .from(menuOrders)
        .where(and(eq(menuOrders.restaurantId, restaurantId), eq(menuOrders.idempotencyKey, input.idempotencyKey)))
        .limit(1);
      if (again) return { ...again, created: false };

      let sessionId: string | null = null;
      if (input.tableId) {
        const [open] = await tx
          .select()
          .from(tableSessions)
          .where(and(eq(tableSessions.tableId, input.tableId), eq(tableSessions.status, "open")))
          .limit(1);
        if (open && !isStaleTab(open.openedAt, now)) {
          sessionId = open.id;
        } else {
          // A stale tab (> 12 h) is closed automatically; the new order opens a fresh tab.
          if (open) {
            await tx.update(tableSessions).set({ status: "closed", closedAt: now, paymentMethod: "auto" }).where(eq(tableSessions.id, open.id));
          }
          const [tab] = await tx.insert(tableSessions).values({ restaurantId, tableId: input.tableId }).returning({ id: tableSessions.id });
          sessionId = tab.id;
        }
      }

      const [{ next }] = await tx.select({ next: max(menuOrders.seq) }).from(menuOrders).where(eq(menuOrders.restaurantId, restaurantId));
      const seq = (next ?? 0) + 1;

      const [order] = await tx
        .insert(menuOrders)
        .values({
          restaurantId,
          seq,
          kind: input.kind,
          tableId: input.tableId,
          sessionId,
          status: input.status,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          pickupAt: input.pickupAt,
          note: input.note,
          locale: input.locale,
          totalMillimes: priced.total,
          idempotencyKey: input.idempotencyKey,
          createdByUserId: input.createdByUserId,
          acceptedAt: input.status === "accepted" ? now : null,
        })
        .returning({ id: menuOrders.id, seq: menuOrders.seq });

      await tx.insert(menuOrderItems).values(
        priced.lines.map((l) => ({
          orderId: order.id,
          menuItemId: l.menuItemId,
          name: names.get(l.menuItemId) ?? "—",
          priceMillimes: l.priceMillimes,
          quantity: l.quantity,
          note: l.note || null,
          options: l.options,
        })),
      );
      return { ...order, created: true };
    });
    return { ok: true, orderId: created.id, seq: created.seq, created: created.created, totalMillimes: priced.total };
  } catch (e) {
    console.error("createMenuOrder failed", e);
    return { ok: false, error: "generic" };
  }
}
