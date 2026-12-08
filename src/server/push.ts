import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";
import { db } from "@/db";
import { clients, pushSubscriptions, restaurantMembers, restaurants, users } from "@/db/schema";
import { env } from "@/lib/env";
import { pushConfigFrom, summarizePushOutcomes, type PushOutcome, type PushPayload } from "@/lib/push";

/** VAPID config, or null when push is not configured (every push call is then a no-op). */
export const pushConfig = () => pushConfigFrom(env());

/**
 * Devices to notify for a restaurant: subscriptions whose user can still open its board
 * (Bonna staff roles, the restaurant owner, or an active team member). Access lost → the device is skipped.
 */
async function recipients(restaurantId: string) {
  const members = await db
    .select({ userId: restaurantMembers.userId })
    .from(restaurantMembers)
    .where(and(eq(restaurantMembers.restaurantId, restaurantId), eq(restaurantMembers.active, true)));
  const memberIds = new Set(members.map((m) => m.userId));
  const rows = await db
    .select({ s: pushSubscriptions, role: users.role, ownerId: clients.userId })
    .from(pushSubscriptions)
    .innerJoin(users, eq(users.id, pushSubscriptions.userId))
    .innerJoin(restaurants, eq(restaurants.id, pushSubscriptions.restaurantId))
    .innerJoin(clients, eq(clients.id, restaurants.clientId))
    .where(eq(pushSubscriptions.restaurantId, restaurantId));
  return rows.filter((r) => r.role === "admin" || r.role === "designer" || r.ownerId === r.s.userId || memberIds.has(r.s.userId)).map((r) => r.s);
}

/**
 * Sends one notification to every opted-in device of the restaurant, in each device's language.
 * Expired subscriptions (404 / 410) are deleted. Never throws for a single failed device.
 */
export async function pushToRestaurant(
  restaurantId: string,
  build: (locale: string) => Promise<Omit<PushPayload, "url">>,
  opts: { ttlSeconds?: number } = {},
) {
  const config = pushConfig();
  if (!config) return { sent: 0, failed: 0, expired: [] as string[] };
  const subs = await recipients(restaurantId);
  if (subs.length === 0) return { sent: 0, failed: 0, expired: [] as string[] };

  const copies = new Map<string, Promise<Omit<PushPayload, "url">>>();
  const copyFor = (locale: string) => {
    if (!copies.has(locale)) copies.set(locale, build(locale));
    return copies.get(locale)!;
  };

  const outcomes = await Promise.all(
    subs.map(async (s): Promise<PushOutcome> => {
      try {
        const payload: PushPayload = { ...(await copyFor(s.locale)), url: s.path };
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
          TTL: opts.ttlSeconds ?? 600,
          urgency: "high",
          timeout: 8000,
        });
        return { endpoint: s.endpoint, ok: true };
      } catch (e) {
        const statusCode = e instanceof WebPushError ? e.statusCode : undefined;
        if (!statusCode || (statusCode !== 404 && statusCode !== 410)) console.warn("[push] send failed", statusCode ?? (e as Error).message);
        return { endpoint: s.endpoint, ok: false, statusCode };
      }
    }),
  );

  const summary = summarizePushOutcomes(outcomes);
  // A dead endpoint is dead for every restaurant it was registered for.
  if (summary.expired.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, summary.expired));
  return summary;
}
