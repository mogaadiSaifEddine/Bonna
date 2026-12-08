import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { restaurantTables, restaurants } from "@/db/schema";
import { generateTableToken } from "@/lib/menu-orders";
import { rotationDue } from "@/lib/token-rotation";
import { orderingSettings } from "@/server/menu-orders";

/** Gives every non-deleted table a new QR token. Old QR codes stop working at once; open tabs are unaffected. */
export async function rotateTableTokens(restaurantId: string, now = new Date()): Promise<number> {
  const tables = await db
    .select({ id: restaurantTables.id })
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, restaurantId), isNull(restaurantTables.deletedAt)));
  for (const t of tables) {
    await db.update(restaurantTables).set({ token: generateTableToken(), updatedAt: now }).where(eq(restaurantTables.id, t.id));
  }
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1);
  if (r) {
    await db
      .update(restaurants)
      .set({ ordering: { ...orderingSettings(r), tokenRotatedAt: now.toISOString() } })
      .where(eq(restaurants.id, restaurantId));
  }
  return tables.length;
}

/** Cron entry point: rotates every restaurant whose schedule is due. */
export async function rotateDueRestaurants(now = new Date()): Promise<{ checked: number; rotated: number }> {
  const rows = await db.select().from(restaurants).where(isNull(restaurants.deletedAt));
  let rotated = 0;
  for (const r of rows) {
    if (!r.ordering) continue;
    if (rotationDue(orderingSettings(r), now)) {
      await rotateTableTokens(r.id, now);
      rotated++;
    }
  }
  return { checked: rows.length, rotated };
}
