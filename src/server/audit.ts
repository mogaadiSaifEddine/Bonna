import "server-only";
import { desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";

/**
 * Records who did what. Never throws: auditing must not break the action.
 * Pass `restaurantId` for restaurant operations (orders, tabs, team): those rows feed the
 * restaurant's own activity list and stay out of the back-office journal.
 */
export async function audit(actorId: string | null, action: string, entityId?: string | null, restaurantId?: string | null) {
  try {
    await db.insert(auditLog).values({ actorId, action, entityId: entityId ?? null, restaurantId: restaurantId ?? null });
  } catch (e) {
    console.error("audit failed", e);
  }
}

export async function listAudit(limit = 200) {
  return db
    .select({ id: auditLog.id, action: auditLog.action, entityId: auditLog.entityId, at: auditLog.createdAt, actor: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(isNull(auditLog.restaurantId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}
