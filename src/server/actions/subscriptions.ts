"use server";

import { and, count, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { clients, users, menus, payments, restaurants, subscriptions } from "@/db/schema";
import { assertRole, AuthError } from "@/lib/auth/session";
import { MENU_PLANS } from "@/lib/menu-plans";
import { slugify } from "@/lib/slug";
import { cycleMonths, renewalPeriod, subscriptionState, todayInTunis } from "@/lib/subscription";
import { canCreateRestaurant, TRIAL_PLAN, trialEligible, trialPeriod } from "@/lib/trial";
import { cleanText } from "@/lib/validation";
import { revalidatePublicMenu } from "@/server/menus";

export type SubResult = { ok: true; id?: string } | { ok: false; error: string };

async function adminOnly(fn: (userId: string) => Promise<SubResult>): Promise<SubResult> {
  try {
    const user = await assertRole(["admin"]);
    return await fn(user.id);
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

async function revalidate(restaurantId: string) {
  const [r] = await db.select({ slug: restaurants.slug }).from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1);
  if (r) revalidatePublicMenu(r.slug);
  revalidatePath("/[locale]/admin", "layout");
  revalidatePath("/[locale]/compte", "layout");
}

const periodSchema = z.object({
  plan: z.enum(MENU_PLANS),
  cycle: z.enum(["monthly", "yearly"]),
  periods: z.coerce.number().int().min(1).max(36),
  priceMillimes: z.coerce.number().int().min(0).max(100_000_000),
  /** Record a confirmed payment for this period. */
  paymentMethod: z.enum(["none", "cod", "bank_transfer", "d17", "online"]),
  reference: cleanText(120).optional(),
  notes: cleanText(500).optional(),
});

/** Starts a subscription, or renews the restaurant's current one (continuing after its end date). */
export async function renewSubscription(input: unknown): Promise<SubResult> {
  return adminOnly(async (userId) => {
    const parsed = periodSchema.extend({ restaurantId: z.uuid() }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "validation" };
    const d = parsed.data;
    const today = todayInTunis();
    const months = cycleMonths(d.cycle, d.periods);
    const id = await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.restaurantId, d.restaurantId), eq(subscriptions.status, "active")))
        .orderBy(desc(subscriptions.endsOn))
        .limit(1);
      const running = current && subscriptionState(current, today) !== "expired" ? current : null;
      const period = renewalPeriod(running, months, today);
      let subId: string;
      if (running) {
        // Extend the same row: one subscription per restaurant, history via payments.
        await tx
          .update(subscriptions)
          .set({ plan: d.plan, billingCycle: d.cycle, priceMillimes: d.priceMillimes, endsOn: period.endsOn, trial: false, lastRenewedAt: new Date(), renewedById: userId, notes: d.notes ?? running.notes })
          .where(eq(subscriptions.id, running.id));
        subId = running.id;
      } else {
        const [row] = await tx
          .insert(subscriptions)
          .values({ restaurantId: d.restaurantId, plan: d.plan, billingCycle: d.cycle, priceMillimes: d.priceMillimes, startsOn: period.startsOn, endsOn: period.endsOn, lastRenewedAt: new Date(), renewedById: userId, notes: d.notes })
          .returning({ id: subscriptions.id });
        subId = row.id;
      }
      if (d.paymentMethod !== "none" && d.priceMillimes > 0) {
        await tx.insert(payments).values({
          subscriptionId: subId,
          type: "subscription",
          method: d.paymentMethod,
          amountMillimes: d.priceMillimes,
          status: "confirmed",
          reference: d.reference,
          confirmedById: userId,
          confirmedAt: new Date(),
          note: `${d.plan} · ${d.periods} × ${d.cycle} · ${period.startsOn} → ${period.endsOn}`,
        });
      }
      await tx.insert(menus).values({ restaurantId: d.restaurantId }).onConflictDoNothing();
      return subId;
    });
    await revalidate(d.restaurantId);
    return { ok: true, id };
  });
}

export async function changePlan(subscriptionId: string, plan: string): Promise<SubResult> {
  return adminOnly(async () => {
    const parsed = z.object({ id: z.uuid(), plan: z.enum(MENU_PLANS) }).safeParse({ id: subscriptionId, plan });
    if (!parsed.success) return { ok: false, error: "validation" };
    const [row] = await db.update(subscriptions).set({ plan: parsed.data.plan }).where(eq(subscriptions.id, parsed.data.id)).returning();
    if (!row) return { ok: false, error: "not_found" };
    await revalidate(row.restaurantId);
    return { ok: true };
  });
}

export async function cancelSubscription(subscriptionId: string): Promise<SubResult> {
  return adminOnly(async () => {
    if (!z.uuid().safeParse(subscriptionId).success) return { ok: false, error: "validation" };
    const [row] = await db.update(subscriptions).set({ status: "cancelled" }).where(eq(subscriptions.id, subscriptionId)).returning();
    if (!row) return { ok: false, error: "not_found" };
    await revalidate(row.restaurantId);
    return { ok: true };
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const restaurantInput = z.object({ name: cleanText(80).pipe(z.string().min(2)), slug: cleanText(48).optional() });

/** The user's client record, created on first need (users who signed up on their own have none). */
async function ensureClient(user: { id: string; phone: string | null }) {
  await db.insert(clients).values({ userId: user.id, phone: user.phone }).onConflictDoNothing({ target: clients.userId });
  const [client] = await db.select({ id: clients.id }).from(clients).where(eq(clients.userId, user.id)).limit(1);
  return client ?? null;
}

/** First free slug derived from the wish (or the name): `name`, `name-2`, ... */
async function freeSlug(wish: string) {
  const base = slugify(wish) || "restaurant";
  let slug = base;
  for (let i = 2; ; i++) {
    const [clash] = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, slug)).limit(1);
    if (!clash) return slug;
    slug = `${base}-${i}`;
  }
}

async function insertRestaurant(tx: Tx, clientId: string, name: string, slug: string) {
  const [r] = await tx.insert(restaurants).values({ clientId, name, slug }).returning({ id: restaurants.id });
  await tx.insert(menus).values({ restaurantId: r.id });
  return r.id;
}

/** Staff: creates a restaurant for any user account (no trial; subscriptions are recorded by admin). */
export async function createRestaurant(input: unknown): Promise<SubResult> {
  try {
    await assertRole(["admin", "designer"]);
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
  const parsed = restaurantInput.extend({ ownerUserId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const [owner] = await db.select({ id: users.id, phone: users.phone }).from(users).where(eq(users.id, parsed.data.ownerUserId)).limit(1);
  if (!owner) return { ok: false, error: "not_found" };
  const client = await ensureClient(owner);
  if (!client) return { ok: false, error: "not_found" };
  const slug = await freeSlug(parsed.data.slug || parsed.data.name);
  const id = await db.transaction((tx) => insertRestaurant(tx, client.id, parsed.data.name, slug));
  revalidatePath("/[locale]/admin/restaurants", "layout");
  return { ok: true, id };
}

/**
 * Self-serve: a signed-up client creates their own restaurant (up to MAX_SELF_SERVE_RESTAURANTS).
 * The first one starts a free premium trial, once per client.
 */
export async function createMyRestaurant(input: unknown): Promise<SubResult & { trial?: boolean }> {
  let userId: string;
  try {
    userId = (await assertRole(["client"])).id;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
  const parsed = restaurantInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const [owner] = await db.select({ id: users.id, phone: users.phone }).from(users).where(eq(users.id, userId)).limit(1);
  if (!owner) return { ok: false, error: "not_found" };
  const client = await ensureClient(owner);
  if (!client) return { ok: false, error: "not_found" };
  const slug = await freeSlug(parsed.data.slug || parsed.data.name);

  const res = await db.transaction(async (tx) => {
    // Lock the client row: concurrent submissions cannot both pass the limit or both start a trial.
    const [locked] = await tx.select({ id: clients.id, trialUsedAt: clients.trialUsedAt }).from(clients).where(eq(clients.id, client.id)).for("update");
    const [{ n }] = await tx.select({ n: count() }).from(restaurants).where(and(eq(restaurants.clientId, client.id), isNull(restaurants.deletedAt)));
    if (!canCreateRestaurant(n)) return null;
    // Any past subscription (even on a deleted restaurant) rules the trial out.
    const [had] = await tx
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .innerJoin(restaurants, eq(restaurants.id, subscriptions.restaurantId))
      .where(eq(restaurants.clientId, client.id))
      .limit(1);
    const id = await insertRestaurant(tx, client.id, parsed.data.name, slug);
    const trial = trialEligible(locked ?? null, !!had);
    if (trial) {
      const period = trialPeriod(todayInTunis());
      await tx.insert(subscriptions).values({ restaurantId: id, plan: TRIAL_PLAN, trial: true, priceMillimes: 0, startsOn: period.startsOn, endsOn: period.endsOn, notes: "trial" });
      await tx.update(clients).set({ trialUsedAt: new Date() }).where(eq(clients.id, client.id));
    }
    return { id, trial };
  });
  if (!res) return { ok: false, error: "restaurant_limit" };
  revalidatePath("/[locale]/admin/restaurants", "layout");
  revalidatePath("/[locale]/compte", "layout");
  return { ok: true, id: res.id, trial: res.trial };
}
