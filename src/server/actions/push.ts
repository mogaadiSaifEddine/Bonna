"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { isBoardPath, localeOfPath } from "@/lib/push";
import { can } from "@/lib/team";
import { restaurantOpsRole } from "@/server/team";
import { pushConfig } from "@/server/push";

export type PushResult = { ok: true } | { ok: false; error: string };
export type PushStatus = { ok: true; publicKey: string | null; subscribed: boolean } | { ok: false; error: string };

const endpointSchema = z.url({ protocol: /^https$/ }).max(2000);
const keySchema = z.string().min(8).max(300).regex(/^[A-Za-z0-9_\-=+/]+$/);

/** Signed-in user with access to the restaurant's board (owner, Bonna staff or team member). */
async function boardUser(restaurantId: unknown) {
  if (!z.uuid().safeParse(restaurantId).success) throw new AuthError("forbidden");
  const user = await getCurrentUser();
  if (!user) throw new AuthError("unauthenticated");
  const access = await restaurantOpsRole(user, restaurantId as string);
  if (!access || !can(access.role, "board")) throw new AuthError("forbidden");
  return { user, restaurant: access.restaurant };
}

async function guarded<T extends { ok: boolean }>(fn: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

/** Whether push is configured (public key) and whether this device is already opted in for the restaurant. */
export async function getPushStatus(input: { restaurantId: string; endpoint?: string | null }): Promise<PushStatus> {
  return guarded(async () => {
    const { user, restaurant } = await boardUser(input.restaurantId);
    const config = pushConfig();
    if (!config) return { ok: true as const, publicKey: null, subscribed: false };
    let subscribed = false;
    if (input.endpoint && endpointSchema.safeParse(input.endpoint).success) {
      const [row] = await db
        .select({ id: pushSubscriptions.id })
        .from(pushSubscriptions)
        .where(and(eq(pushSubscriptions.restaurantId, restaurant.id), eq(pushSubscriptions.endpoint, input.endpoint), eq(pushSubscriptions.userId, user.id)))
        .limit(1);
      subscribed = !!row;
    }
    return { ok: true as const, publicKey: config.publicKey, subscribed };
  });
}

const saveSchema = z.object({
  restaurantId: z.uuid(),
  endpoint: endpointSchema,
  keys: z.object({ p256dh: keySchema, auth: keySchema }),
  path: z.string().max(200),
});

/** Opts this device in to the restaurant's order alerts (one row per restaurant + device). */
export async function savePushSubscription(input: z.input<typeof saveSchema>): Promise<PushResult> {
  return guarded(async () => {
    const parsed = saveSchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "validation" };
    const { user, restaurant } = await boardUser(parsed.data.restaurantId);
    if (!pushConfig()) return { ok: false as const, error: "push_disabled" };
    if (!isBoardPath(parsed.data.path, restaurant.id)) return { ok: false as const, error: "validation" };
    const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
    const values = {
      userId: user.id,
      restaurantId: restaurant.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      locale: localeOfPath(parsed.data.path),
      path: parsed.data.path,
      userAgent,
    };
    await db
      .insert(pushSubscriptions)
      .values(values)
      .onConflictDoUpdate({
        target: [pushSubscriptions.restaurantId, pushSubscriptions.endpoint],
        set: { userId: values.userId, p256dh: values.p256dh, auth: values.auth, locale: values.locale, path: values.path, userAgent, updatedAt: new Date() },
      });
    return { ok: true as const };
  });
}

/** Opts this device out for the restaurant (other restaurants on the same device keep their alerts). */
export async function deletePushSubscription(input: { restaurantId: string; endpoint: string }): Promise<PushResult> {
  return guarded(async () => {
    const { restaurant } = await boardUser(input.restaurantId);
    if (!endpointSchema.safeParse(input.endpoint).success) return { ok: false as const, error: "validation" };
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.restaurantId, restaurant.id), eq(pushSubscriptions.endpoint, input.endpoint)));
    return { ok: true as const };
  });
}
