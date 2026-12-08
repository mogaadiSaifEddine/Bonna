import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { clients, menus, orderItems, packs, restaurants, subscriptions, users } from "@/db/schema";
import { addDays, EXPIRING_DAYS, renewalPeriod, subscriptionState, todayInTunis } from "@/lib/subscription";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const PLAN_RANK = { basic: 0, standard: 1, premium: 2 } as const;

/**
 * When an order containing a pack with digital-menu months is completed, start
 * (or extend) the restaurant's subscription. Idempotent per order.
 */
export async function activatePackSubscriptions(
  tx: Tx,
  order: { id: string; restaurantId: string | null },
  actorId: string | null,
): Promise<boolean> {
  if (!order.restaurantId) return false;
  const [already] = await tx.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.sourceOrderId, order.id)).limit(1);
  if (already) return false;
  const lines = await tx
    .select({ plan: packs.menuPlan, months: packs.menuMonths, quantity: orderItems.quantity })
    .from(orderItems)
    .innerJoin(packs, eq(packs.id, orderItems.packId))
    .where(and(eq(orderItems.orderId, order.id), isNull(orderItems.parentItemId), isNotNull(packs.menuPlan), isNotNull(packs.menuMonths)));
  if (lines.length === 0) return false;

  const plan = lines.map((l) => l.plan!).sort((a, b) => PLAN_RANK[b] - PLAN_RANK[a])[0];
  const months = lines.reduce((sum, l) => sum + (l.months ?? 0) * l.quantity, 0);
  if (months <= 0) return false;
  const today = todayInTunis();

  const existing = await tx
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.restaurantId, order.restaurantId), eq(subscriptions.status, "active")))
    .orderBy(desc(subscriptions.endsOn))
    .limit(1);
  const current = existing[0] && subscriptionState(existing[0], today) !== "expired" ? existing[0] : null;
  const period = renewalPeriod(current, months, today);

  await tx.insert(subscriptions).values({
    restaurantId: order.restaurantId,
    // A running free trial (premium) must not upgrade the paid plan.
    plan: current && !current.trial && PLAN_RANK[current.plan] > PLAN_RANK[plan] ? current.plan : plan,
    billingCycle: months % 12 === 0 ? "yearly" : "monthly",
    priceMillimes: 0, // included in the pack price
    startsOn: period.startsOn,
    endsOn: period.endsOn,
    lastRenewedAt: new Date(),
    renewedById: actorId,
    sourceOrderId: order.id,
    notes: "pack",
  });
  await tx.insert(menus).values({ restaurantId: order.restaurantId }).onConflictDoNothing();
  return true;
}

/** Subscriptions ending soon or recently ended (admin follow-up list). */
export async function listSubscriptionsAdmin(filter: "expiring" | "expired" | "all" = "expiring") {
  const today = todayInTunis();
  const where =
    filter === "expiring"
      ? and(eq(subscriptions.status, "active"), lte(subscriptions.endsOn, addDays(today, EXPIRING_DAYS)), gte(subscriptions.endsOn, addDays(today, -30)))
      : filter === "expired"
        ? and(eq(subscriptions.status, "active"), lte(subscriptions.endsOn, addDays(today, -1)))
        : undefined;
  const rows = await db
    .select({
      s: subscriptions,
      restaurantName: restaurants.name,
      restaurantSlug: restaurants.slug,
      ownerName: users.name,
      ownerPhone: clients.phone,
      ownerWhatsapp: clients.whatsapp,
    })
    .from(subscriptions)
    .innerJoin(restaurants, eq(restaurants.id, subscriptions.restaurantId))
    .innerJoin(clients, eq(clients.id, restaurants.clientId))
    .innerJoin(users, eq(users.id, clients.userId))
    .where(where)
    .orderBy(asc(subscriptions.endsOn));
  // Only the latest subscription of each restaurant matters (older rows were superseded).
  const all = await db.select({ id: subscriptions.id, restaurantId: subscriptions.restaurantId }).from(subscriptions).where(eq(subscriptions.status, "active")).orderBy(desc(subscriptions.endsOn));
  const latest = new Map<string, string>();
  for (const r of all) if (!latest.has(r.restaurantId)) latest.set(r.restaurantId, r.id);
  return rows
    .filter((r) => r.s.status === "cancelled" || latest.get(r.s.restaurantId) === r.s.id)
    .map((r) => ({ ...r, state: subscriptionState(r.s, today) }));
}

export async function countExpiring() {
  return (await listSubscriptionsAdmin("expiring")).length;
}

export async function subscriptionsFor(restaurantIds: string[]) {
  if (!restaurantIds.length) return [];
  return db.select().from(subscriptions).where(inArray(subscriptions.restaurantId, restaurantIds)).orderBy(desc(subscriptions.endsOn));
}
