import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, restaurantMembers } from "@/db/schema";
import type { Membership } from "@/lib/team";
import { getRestaurant, type Restaurant } from "@/server/menus";

export type OpsLookup = { restaurant: Restaurant; ownerUserId: string | null; membership: Membership | null };

/**
 * Everything needed to decide a user's role in one restaurant: the restaurant (not deleted),
 * its owner's user id and the user's team membership. Null for an unknown restaurant.
 * Kept apart from the decision (src/lib/team.ts) so access tests can stub the database.
 */
export async function lookupOps(userId: string, restaurantId: string): Promise<OpsLookup | null> {
  const restaurant = await getRestaurant(restaurantId);
  if (!restaurant) return null;
  const [[owner], [member]] = await Promise.all([
    db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, restaurant.clientId)).limit(1),
    db
      .select({ role: restaurantMembers.role, active: restaurantMembers.active })
      .from(restaurantMembers)
      .where(and(eq(restaurantMembers.restaurantId, restaurant.id), eq(restaurantMembers.userId, userId)))
      .limit(1),
  ]);
  return { restaurant, ownerUserId: owner?.userId ?? null, membership: member ?? null };
}
