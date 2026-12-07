"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { clients, users, menus, payments, restaurants, subscriptions } from "@/db/schema";
import { assertRole, AuthError } from "@/lib/auth/session";
import { MENU_PLANS } from "@/lib/menu-plans";
import { slugify } from "@/lib/slug";
import { cycleMonths, renewalPeriod, subscriptionState, todayInTunis } from "@/lib/subscription";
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
          .set({ plan: d.plan, billingCycle: d.cycle, priceMillimes: d.priceMillimes, endsOn: period.endsOn, lastRenewedAt: new Date(), renewedById: userId, notes: d.notes ?? running.notes })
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

export async function createRestaurant(input: unknown): Promise<SubResult> {
  try {
    await assertRole(["admin", "designer"]);
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
  const parsed = z.object({ ownerUserId: z.uuid(), name: cleanText(80).pipe(z.string().min(2)), slug: cleanText(48).optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  // The owner is a user account; give them a client record if they signed up on their own.
  const [owner] = await db.select({ id: users.id, phone: users.phone }).from(users).where(eq(users.id, parsed.data.ownerUserId)).limit(1);
  if (!owner) return { ok: false, error: "not_found" };
  await db.insert(clients).values({ userId: owner.id, phone: owner.phone }).onConflictDoNothing({ target: clients.userId });
  const [client] = await db.select({ id: clients.id }).from(clients).where(eq(clients.userId, owner.id)).limit(1);
  if (!client) return { ok: false, error: "not_found" };
  const base = slugify(parsed.data.slug || parsed.data.name) || "restaurant";
  let slug = base;
  for (let i = 2; ; i++) {
    const [clash] = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, slug)).limit(1);
    if (!clash) break;
    slug = `${base}-${i}`;
  }
  const id = await db.transaction(async (tx) => {
    const [r] = await tx.insert(restaurants).values({ clientId: client.id, name: parsed.data.name, slug }).returning({ id: restaurants.id });
    await tx.insert(menus).values({ restaurantId: r.id });
    return r.id;
  });
  revalidatePath("/[locale]/admin/restaurants", "layout");
  return { ok: true, id };
}
