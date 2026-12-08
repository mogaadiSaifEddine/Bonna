import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { auditLog, menuOrders, restaurantMembers, restaurants, restaurantTables, tableSessions, users } from "@/db/schema";
import { AuthError, type SessionUser } from "@/lib/auth/session";
import { can, resolveOpsRole, type OpsCapability, type OpsRole, type TeamRole } from "@/lib/team";
import { itemNames } from "@/server/menu-orders";
import type { Restaurant } from "@/server/menus";
import { lookupOps } from "@/server/team-lookup";

export type OpsAccess = { restaurant: Restaurant; role: OpsRole };

/** The user's role in this restaurant's operations, or null (unknown restaurant / no access). */
export async function restaurantOpsRole(user: SessionUser, restaurantId: string): Promise<OpsAccess | null> {
  if (!/^[0-9a-f-]{36}$/i.test(restaurantId)) return null;
  const found = await lookupOps(user.id, restaurantId);
  if (!found) return null;
  const role = resolveOpsRole(user, found);
  return role ? { restaurant: found.restaurant, role } : null;
}

/**
 * Authorization for restaurant operations (board, staff orders, availability, stats, team).
 * Throws AuthError("forbidden") when the user lacks the capability. Owner pages
 * (profile, menu editor, design, links, billing) keep using restaurantViewAccess /
 * restaurantEditAccess, which never grant anything to team members.
 */
export async function restaurantOpsAccess(user: SessionUser, restaurantId: string, capability: OpsCapability): Promise<OpsAccess> {
  const access = await restaurantOpsRole(user, restaurantId);
  if (!access || !can(access.role, capability)) throw new AuthError("forbidden");
  return access;
}

/** Active team memberships of a user (restaurant not deleted), for the post-login landing. */
export const listMembershipsForUser = cache(async (userId: string) => {
  return db
    .select({ restaurantId: restaurants.id, name: restaurants.name, role: restaurantMembers.role })
    .from(restaurantMembers)
    .innerJoin(restaurants, eq(restaurants.id, restaurantMembers.restaurantId))
    .where(and(eq(restaurantMembers.userId, userId), eq(restaurantMembers.active, true), isNull(restaurants.deletedAt)))
    .orderBy(asc(restaurants.name));
});

export type TeamMemberView = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  role: TeamRole;
  active: boolean;
  createdAt: string;
};

export async function listTeam(restaurantId: string): Promise<TeamMemberView[]> {
  const rows = await db
    .select({ m: restaurantMembers, name: users.name, email: users.email, phone: users.phone })
    .from(restaurantMembers)
    .innerJoin(users, eq(users.id, restaurantMembers.userId))
    .where(eq(restaurantMembers.restaurantId, restaurantId))
    .orderBy(desc(restaurantMembers.active), asc(users.name));
  return rows.map(({ m, name, email, phone }) => ({
    id: m.id,
    userId: m.userId,
    name,
    email,
    phone,
    role: m.role,
    active: m.active,
    createdAt: m.createdAt.toISOString(),
  }));
}

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Recent restaurant-scoped audit entries (orders, tabs, menu availability, team), newest first,
 * with a readable reference: "#42" for orders, the table label for tabs, the dish name, or the member name.
 */
export async function listRestaurantActivity(restaurantId: string, limit = 50) {
  const rows = await db
    .select({ id: auditLog.id, action: auditLog.action, entityId: auditLog.entityId, at: auditLog.createdAt, actor: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(eq(auditLog.restaurantId, restaurantId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
  const ids = (prefix: string) => [...new Set(rows.filter((r) => r.action.startsWith(prefix) && r.entityId && UUID.test(r.entityId)).map((r) => r.entityId!))];
  const [orderIds, tabIds, itemIds] = [ids("order."), ids("tab."), ids("menu.")];
  const [orderRows, tabRows, names] = await Promise.all([
    orderIds.length
      ? db.select({ id: menuOrders.id, seq: menuOrders.seq }).from(menuOrders).where(and(eq(menuOrders.restaurantId, restaurantId), inArray(menuOrders.id, orderIds)))
      : [],
    tabIds.length
      ? db
          .select({ id: tableSessions.id, label: restaurantTables.label })
          .from(tableSessions)
          .innerJoin(restaurantTables, eq(restaurantTables.id, tableSessions.tableId))
          .where(and(eq(tableSessions.restaurantId, restaurantId), inArray(tableSessions.id, tabIds)))
      : [],
    itemNames(itemIds, "fr"),
  ]);
  const ref = new Map<string, string>([
    ...orderRows.map((o) => [o.id, `#${o.seq}`] as [string, string]),
    ...tabRows.map((x) => [x.id, x.label] as [string, string]),
    ...names,
  ]);
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    at: r.at,
    actor: r.actor,
    ref: r.entityId ? (ref.get(r.entityId) ?? (UUID.test(r.entityId) ? null : r.entityId)) : null,
  }));
}
