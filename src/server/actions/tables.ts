"use server";

import { and, eq, isNull, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { restaurantTables, restaurants, tableSessions, type RestaurantOrdering } from "@/db/schema";
import { AuthError, getCurrentUser, isStaff } from "@/lib/auth/session";
import { generateTableToken } from "@/lib/menu-orders";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { cleanText } from "@/lib/validation";
import { restaurantEditAccess } from "@/server/menus";
import { DEFAULT_ORDERING, orderingSettings } from "@/server/menu-orders";
import { rotateTableTokens } from "@/server/table-tokens";

export type TableResult = { ok: true; id?: string; token?: string } | { ok: false; error: string };

/** Owner (self-edit plan with ordering) or staff. */
async function orderingAccess(restaurantId: unknown) {
  if (!z.uuid().safeParse(restaurantId).success) throw new AuthError("forbidden");
  const user = await getCurrentUser();
  if (!user) throw new AuthError("unauthenticated");
  const access = await restaurantEditAccess(user, restaurantId as string);
  if (!isStaff(user) && !PLAN_FEATURES[access.plan].ordering) throw new AuthError("forbidden");
  return access;
}

async function guarded<T extends { ok: boolean }>(restaurantId: unknown, fn: (r: Awaited<ReturnType<typeof orderingAccess>>) => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    const access = await orderingAccess(restaurantId);
    const res = await fn(access);
    if (res.ok) {
      revalidatePath("/[locale]/admin/restaurants", "layout");
      revalidatePath("/[locale]/compte", "layout");
    }
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

const labelSchema = cleanText(40).pipe(z.string().min(1));
const areaSchema = cleanText(40);

export async function createTable(input: { restaurantId: string; label: string; area?: string }): Promise<TableResult> {
  return guarded(input.restaurantId, async ({ restaurant }) => {
    const label = labelSchema.safeParse(input.label);
    const area = areaSchema.safeParse(input.area ?? "");
    if (!label.success || !area.success) return { ok: false, error: "validation" };
    const [{ pos }] = await db
      .select({ pos: max(restaurantTables.position) })
      .from(restaurantTables)
      .where(eq(restaurantTables.restaurantId, restaurant.id));
    const token = generateTableToken();
    const [row] = await db
      .insert(restaurantTables)
      .values({ restaurantId: restaurant.id, label: label.data, area: area.data || null, token, position: (pos ?? -1) + 1 })
      .returning({ id: restaurantTables.id });
    return { ok: true, id: row.id, token };
  });
}

export async function updateTable(input: { restaurantId: string; tableId: string; label?: string; area?: string; active?: boolean }): Promise<TableResult> {
  return guarded(input.restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(input.tableId).success) return { ok: false, error: "validation" };
    const patch: Partial<typeof restaurantTables.$inferInsert> = {};
    if (input.label !== undefined) {
      const label = labelSchema.safeParse(input.label);
      if (!label.success) return { ok: false, error: "validation" };
      patch.label = label.data;
    }
    if (input.area !== undefined) {
      const area = areaSchema.safeParse(input.area);
      if (!area.success) return { ok: false, error: "validation" };
      patch.area = area.data || null;
    }
    if (input.active !== undefined) {
      if (!input.active) {
        const [open] = await db
          .select({ id: tableSessions.id })
          .from(tableSessions)
          .where(and(eq(tableSessions.tableId, input.tableId), eq(tableSessions.status, "open")))
          .limit(1);
        if (open) return { ok: false, error: "table_has_open_tab" };
      }
      patch.active = input.active;
    }
    const updated = await db
      .update(restaurantTables)
      .set(patch)
      .where(and(eq(restaurantTables.id, input.tableId), eq(restaurantTables.restaurantId, restaurant.id), isNull(restaurantTables.deletedAt)))
      .returning({ id: restaurantTables.id });
    return updated.length ? { ok: true } : { ok: false, error: "not_found" };
  });
}

/** Rotates every table's QR token now (e.g. after a QR code was photographed). Reprint the QR sheet afterwards. */
export async function rotateAllTableTokens(input: { restaurantId: string }): Promise<TableResult> {
  return guarded(input.restaurantId, async ({ restaurant }) => {
    await rotateTableTokens(restaurant.id);
    return { ok: true };
  });
}

/** Issues a new token; the old QR code stops working immediately. */
export async function regenerateTableToken(input: { restaurantId: string; tableId: string }): Promise<TableResult> {
  return guarded(input.restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(input.tableId).success) return { ok: false, error: "validation" };
    const token = generateTableToken();
    const updated = await db
      .update(restaurantTables)
      .set({ token })
      .where(and(eq(restaurantTables.id, input.tableId), eq(restaurantTables.restaurantId, restaurant.id), isNull(restaurantTables.deletedAt)))
      .returning({ id: restaurantTables.id });
    return updated.length ? { ok: true, token } : { ok: false, error: "not_found" };
  });
}

export async function deleteTable(input: { restaurantId: string; tableId: string }): Promise<TableResult> {
  return guarded(input.restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(input.tableId).success) return { ok: false, error: "validation" };
    const [open] = await db
      .select({ id: tableSessions.id })
      .from(tableSessions)
      .where(and(eq(tableSessions.tableId, input.tableId), eq(tableSessions.status, "open")))
      .limit(1);
    if (open) return { ok: false, error: "table_has_open_tab" };
    const updated = await db
      .update(restaurantTables)
      .set({ deletedAt: new Date(), active: false })
      .where(and(eq(restaurantTables.id, input.tableId), eq(restaurantTables.restaurantId, restaurant.id), isNull(restaurantTables.deletedAt)))
      .returning({ id: restaurantTables.id });
    return updated.length ? { ok: true } : { ok: false, error: "not_found" };
  });
}

const settingsSchema = z.object({
  enabled: z.boolean(),
  dineIn: z.boolean(),
  takeaway: z.boolean(),
  paused: z.boolean(),
  requireAcceptance: z.boolean(),
  selfService: z.boolean(),
  tokenRotation: z.enum(["off", "daily", "weekly"]),
  prepMinutes: z.number().int().min(0).max(240),
  // Ticket printing (optional so older clients that do not send them keep the stored values).
  printPaper: z.enum(["58", "80", "a4"]).optional(),
  autoPrintKitchen: z.boolean().optional(),
  kitchenTicketPrices: z.boolean().optional(),
  alertAfterMinutes: z.number().int().min(0).max(60).default(2),
});

export async function saveOrderingSettings(input: { restaurantId: string } & RestaurantOrdering): Promise<TableResult> {
  return guarded(input.restaurantId, async ({ restaurant }) => {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "validation" };
    const next = { ...DEFAULT_ORDERING, ...orderingSettings(restaurant), ...parsed.data };
    await db.update(restaurants).set({ ordering: next }).where(eq(restaurants.id, restaurant.id));
    return { ok: true };
  });
}
