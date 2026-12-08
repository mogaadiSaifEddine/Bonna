"use server";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { menuCategories, menuItems, menus, restaurantTables } from "@/db/schema";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { checkCartShape, ORDER_LIMITS } from "@/lib/menu-orders";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { isOnline } from "@/lib/subscription";
import { cleanText } from "@/lib/validation";
import { normalizeTnPhone } from "@/lib/whatsapp";
import { audit } from "@/server/audit";
import { currentSubscription, revalidatePublicMenu, subState } from "@/server/menus";
import { createMenuOrder, type PlaceResult } from "@/server/order-core";
import { restaurantOpsAccess } from "@/server/team";

/* -------------------------------------------------------------------------- */
/* Staff-entered orders (waiter takes the order at the table or the counter)  */
/* -------------------------------------------------------------------------- */

const lineSchema = z.object({
  menuItemId: z.uuid(),
  quantity: z.number().int().min(1).max(ORDER_LIMITS.maxQuantityPerLine),
  note: cleanText(200).optional(),
});

const staffOrderSchema = z.object({
  restaurantId: z.uuid(),
  kind: z.enum(["dine_in", "takeaway"]),
  tableId: z.uuid().nullish(),
  customerName: cleanText(80).optional(),
  customerPhone: z.string().max(30).optional(),
  note: cleanText(300).optional(),
  lines: z.array(lineSchema).max(ORDER_LIMITS.maxLinesPerOrder + 1),
  idempotencyKey: z.string().min(8).max(80),
});

export type StaffOrderInput = z.input<typeof staffOrderSchema>;

/**
 * An order entered from the board by a waiter, manager, the owner or platform staff.
 * Same price recompute and tab logic as diner orders (createMenuOrder), but no honeypot
 * or rate limits, it starts `accepted`, records who entered it, and works while diner
 * ordering is paused or switched off. It still needs a plan that includes ordering.
 */
export async function createStaffOrder(input: StaffOrderInput): Promise<PlaceResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    if (!z.uuid().safeParse(input?.restaurantId).success) return { ok: false, error: "forbidden" };
    const { restaurant, role } = await restaurantOpsAccess(user, input.restaurantId, "createOrder");

    const parsed = staffOrderSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "validation" };
    const d = parsed.data;
    const shape = checkCartShape(d.lines);
    if (shape) return { ok: false, error: shape };

    const subscription = await currentSubscription(restaurant.id);
    const plan = subscription?.plan ?? "basic";
    if (role !== "platform" && (!PLAN_FEATURES[plan].ordering || !isOnline(subState(subscription)))) return { ok: false, error: "ordering_unavailable" };

    const [menu] = await db.select().from(menus).where(eq(menus.restaurantId, restaurant.id)).limit(1);
    if (!menu) return { ok: false, error: "ordering_unavailable" };

    let tableId: string | null = null;
    let customerPhone: string | null = null;
    if (d.kind === "dine_in") {
      if (!d.tableId) return { ok: false, error: "invalid_table" };
      const [table] = await db
        .select({ id: restaurantTables.id })
        .from(restaurantTables)
        .where(and(eq(restaurantTables.id, d.tableId), eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.active, true), isNull(restaurantTables.deletedAt)))
        .limit(1);
      if (!table) return { ok: false, error: "invalid_table" };
      tableId = table.id;
    } else {
      const fieldErrors: Record<string, string> = {};
      if (!d.customerName?.trim()) fieldErrors.customerName = "required";
      if (d.customerPhone?.trim()) {
        customerPhone = normalizeTnPhone(d.customerPhone);
        if (!customerPhone) fieldErrors.customerPhone = "invalid_phone";
      }
      if (Object.keys(fieldErrors).length) return { ok: false, error: "validation", fieldErrors };
    }

    const res = await createMenuOrder({
      restaurant,
      menu,
      plan,
      kind: d.kind,
      tableId,
      lines: d.lines,
      customerName: d.kind === "takeaway" ? d.customerName!.trim() : null,
      customerPhone,
      pickupAt: null,
      note: d.note || null,
      // Item names are snapshotted in the menu's main language (what the kitchen reads).
      locale: menu.defaultLanguage,
      idempotencyKey: d.idempotencyKey,
      status: "accepted",
      createdByUserId: user.id,
    });
    if (res.ok) await audit(user.id, "order.created", res.orderId, restaurant.id);
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

/* -------------------------------------------------------------------------- */
/* Managers: item availability                                                 */
/* -------------------------------------------------------------------------- */

export async function setItemAvailabilityAsTeam(input: { restaurantId: string; itemId: string; available: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    if (!z.uuid().safeParse(input?.restaurantId).success) return { ok: false, error: "forbidden" };
    const { restaurant } = await restaurantOpsAccess(user, input.restaurantId, "availability");
    if (!z.uuid().safeParse(input.itemId).success || typeof input.available !== "boolean") return { ok: false, error: "validation" };

    // The item must belong to this restaurant's menu.
    const [item] = await db
      .select({ id: menuItems.id })
      .from(menuItems)
      .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
      .innerJoin(menus, eq(menus.id, menuCategories.menuId))
      .where(and(eq(menuItems.id, input.itemId), eq(menus.restaurantId, restaurant.id), isNull(menuItems.deletedAt)))
      .limit(1);
    if (!item) return { ok: false, error: "not_found" };

    await db.update(menuItems).set({ available: input.available, unavailableUntil: null }).where(eq(menuItems.id, item.id));
    revalidatePublicMenu(restaurant.slug);
    await audit(user.id, input.available ? "menu.item_available" : "menu.item_unavailable", item.id, restaurant.id);
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}
