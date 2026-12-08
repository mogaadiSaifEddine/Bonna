import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, restaurants, subscriptions } from "@/db/schema";
import { canCreateRestaurant, trialEligible } from "@/lib/trial";

/** What a client may do on their own from /compte: create a restaurant, and whether it comes with a trial. */
export async function selfServeStatus(userId: string) {
  const [client] = await db.select({ id: clients.id, trialUsedAt: clients.trialUsedAt }).from(clients).where(eq(clients.userId, userId)).limit(1);
  if (!client) return { canCreate: true, trialAvailable: true };
  const [[{ n }], [had]] = await Promise.all([
    db.select({ n: count() }).from(restaurants).where(and(eq(restaurants.clientId, client.id), isNull(restaurants.deletedAt))),
    db.select({ id: subscriptions.id }).from(subscriptions).innerJoin(restaurants, eq(restaurants.id, subscriptions.restaurantId)).where(eq(restaurants.clientId, client.id)).limit(1),
  ]);
  return { canCreate: canCreateRestaurant(n), trialAvailable: trialEligible(client, !!had) };
}
