"use server";

import { hashPassword } from "better-auth/crypto";
import { and, count, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { accounts, clients, restaurantMembers, restaurants, sessions, users } from "@/db/schema";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { isOnline } from "@/lib/subscription";
import { isPhoneLoginEmail, MAX_TEAM_MEMBERS, phoneLoginEmail, TEAM_PASSWORD, TEAM_ROLES } from "@/lib/team";
import { emailSchema, requiredText } from "@/lib/validation";
import { normalizeTnPhone } from "@/lib/whatsapp";
import { audit } from "@/server/audit";
import { currentSubscription, subState } from "@/server/menus";
import { restaurantOpsAccess, type OpsAccess } from "@/server/team";

export type TeamResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Team management: the owner (any plan, so access can always be revoked) or platform staff. */
async function withTeamAdmin(restaurantId: unknown, fn: (access: OpsAccess, actorId: string) => Promise<TeamResult>): Promise<TeamResult> {
  try {
    if (!z.uuid().safeParse(restaurantId).success) return { ok: false, error: "validation" };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    const access = await restaurantOpsAccess(user, restaurantId as string, "manageTeam");
    const res = await fn(access, user.id);
    if (res.ok) {
      revalidatePath("/[locale]/compte/restaurants/[id]/equipe", "page");
      revalidatePath("/[locale]/admin/restaurants/[id]/equipe", "page");
    }
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

const passwordSchema = z.string().min(TEAM_PASSWORD.min).max(TEAM_PASSWORD.max);

const addSchema = z.object({
  restaurantId: z.uuid(),
  name: requiredText(80),
  email: z.string().max(200).optional(),
  phone: z.string().max(30).optional(),
  role: z.enum(TEAM_ROLES),
  password: z.string().max(TEAM_PASSWORD.max),
});

/**
 * Creates a login for a waiter or manager and adds it to the restaurant's team.
 * The owner sets the initial password and hands it over; members without an e-mail
 * sign in with their phone number (see phoneLoginEmail). Always a new account: an
 * existing Bonna account is never attached, so an owner can never take over someone's login.
 */
export async function addTeamMember(input: z.input<typeof addSchema>): Promise<TeamResult> {
  return withTeamAdmin(input?.restaurantId, async ({ restaurant, role }, actorId) => {
    const parsed = addSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "validation" };
    const d = parsed.data;

    if (role !== "platform") {
      const sub = await currentSubscription(restaurant.id);
      if (!PLAN_FEATURES[sub?.plan ?? "basic"].ordering || !isOnline(subState(sub))) return { ok: false, error: "plan_limit" };
    }

    const fieldErrors: Record<string, string> = {};
    const rawEmail = d.email?.trim() ? emailSchema.safeParse(d.email) : null;
    const phone = d.phone?.trim() ? normalizeTnPhone(d.phone) : null;
    if (rawEmail && (!rawEmail.success || isPhoneLoginEmail(rawEmail.data))) fieldErrors.email = "invalid_email";
    if (d.phone?.trim() && !phone) fieldErrors.phone = "invalid_phone";
    if (!d.email?.trim() && !d.phone?.trim()) fieldErrors.email = "email_or_phone";
    if (!passwordSchema.safeParse(d.password).success) fieldErrors.password = "password_short";
    if (Object.keys(fieldErrors).length) return { ok: false, error: "validation", fieldErrors };

    const email = rawEmail?.success ? rawEmail.data : phoneLoginEmail(phone!)!;
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (taken) return { ok: false, error: "account_exists", fieldErrors: { [rawEmail ? "email" : "phone"]: "account_exists" } };

    const [{ n }] = await db.select({ n: count() }).from(restaurantMembers).where(eq(restaurantMembers.restaurantId, restaurant.id));
    if (n >= MAX_TEAM_MEMBERS) return { ok: false, error: "team_full" };

    const hash = await hashPassword(d.password);
    try {
      await db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({ name: d.name, email, phone, role: "client" }).returning({ id: users.id });
        await tx.insert(accounts).values({ userId: u.id, accountId: u.id, providerId: "credential", password: hash });
        await tx.insert(restaurantMembers).values({ restaurantId: restaurant.id, userId: u.id, role: d.role, createdByUserId: actorId });
      });
    } catch (e) {
      // Unique e-mail raced with another request.
      console.error("addTeamMember failed", e);
      return { ok: false, error: "account_exists" };
    }
    await audit(actorId, `team.added_${d.role}`, d.name, restaurant.id);
    return { ok: true };
  });
}

/**
 * Loads a member of this restaurant whose login may be managed by its owner: a plain
 * account that belongs to no other restaurant (as owner or team member).
 */
async function manageableMember(restaurantId: string, memberId: unknown) {
  if (!z.uuid().safeParse(memberId).success) return null;
  const [row] = await db
    .select({ m: restaurantMembers, name: users.name, userRole: users.role })
    .from(restaurantMembers)
    .innerJoin(users, eq(users.id, restaurantMembers.userId))
    .where(and(eq(restaurantMembers.id, memberId as string), eq(restaurantMembers.restaurantId, restaurantId)))
    .limit(1);
  if (!row) return null;
  const [[other], [owns]] = await Promise.all([
    db
      .select({ id: restaurantMembers.id })
      .from(restaurantMembers)
      .where(and(eq(restaurantMembers.userId, row.m.userId), ne(restaurantMembers.restaurantId, restaurantId)))
      .limit(1),
    db
      .select({ id: restaurants.id })
      .from(restaurants)
      .innerJoin(clients, eq(clients.id, restaurants.clientId))
      .where(and(eq(clients.userId, row.m.userId), isNull(restaurants.deletedAt)))
      .limit(1),
  ]);
  return { ...row, shared: !!other || !!owns || row.userRole !== "client" };
}

export async function updateTeamMember(input: { restaurantId: string; memberId: string; role?: string; active?: boolean }): Promise<TeamResult> {
  return withTeamAdmin(input?.restaurantId, async ({ restaurant }, actorId) => {
    const parsed = z.object({ role: z.enum(TEAM_ROLES).optional(), active: z.boolean().optional() }).safeParse({ role: input.role, active: input.active });
    if (!parsed.success) return { ok: false, error: "validation" };
    const member = await manageableMember(restaurant.id, input.memberId);
    if (!member) return { ok: false, error: "not_found" };
    const { role, active } = parsed.data;
    await db
      .update(restaurantMembers)
      .set({ ...(role ? { role } : {}), ...(active !== undefined ? { active } : {}) })
      .where(eq(restaurantMembers.id, member.m.id));
    // Deactivation signs the tablet out at once (access checks read the membership anyway).
    if (active === false && !member.shared) await db.delete(sessions).where(eq(sessions.userId, member.m.userId));
    if (role && role !== member.m.role) await audit(actorId, `team.role_${role}`, member.name, restaurant.id);
    if (active !== undefined && active !== member.m.active) await audit(actorId, active ? "team.activated" : "team.deactivated", member.name, restaurant.id);
    return { ok: true };
  });
}

export async function resetTeamPassword(input: { restaurantId: string; memberId: string; password: string }): Promise<TeamResult> {
  return withTeamAdmin(input?.restaurantId, async ({ restaurant }, actorId) => {
    if (!passwordSchema.safeParse(input.password).success) return { ok: false, error: "validation", fieldErrors: { password: "password_short" } };
    const member = await manageableMember(restaurant.id, input.memberId);
    if (!member) return { ok: false, error: "not_found" };
    if (member.shared) return { ok: false, error: "shared_account" };
    const hash = await hashPassword(input.password);
    const updated = await db
      .update(accounts)
      .set({ password: hash })
      .where(and(eq(accounts.userId, member.m.userId), eq(accounts.providerId, "credential")))
      .returning({ id: accounts.id });
    if (updated.length === 0) {
      await db.insert(accounts).values({ userId: member.m.userId, accountId: member.m.userId, providerId: "credential", password: hash });
    }
    await db.delete(sessions).where(eq(sessions.userId, member.m.userId));
    await audit(actorId, "team.password_reset", member.name, restaurant.id);
    return { ok: true };
  });
}

/** Removes the member and deletes their login (history keeps the rows, without the name). */
export async function removeTeamMember(input: { restaurantId: string; memberId: string }): Promise<TeamResult> {
  return withTeamAdmin(input?.restaurantId, async ({ restaurant }, actorId) => {
    const member = await manageableMember(restaurant.id, input.memberId);
    if (!member) return { ok: false, error: "not_found" };
    if (member.shared) {
      // Never delete an account that is used elsewhere: only drop this membership.
      await db.delete(restaurantMembers).where(eq(restaurantMembers.id, member.m.id));
    } else {
      await db.delete(users).where(eq(users.id, member.m.userId));
    }
    await audit(actorId, "team.removed", member.name, restaurant.id);
    return { ok: true };
  });
}
