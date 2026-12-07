import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";

/** Records who did what in the back-office. Never throws: auditing must not break the action. */
export async function audit(actorId: string | null, action: string, entityId?: string | null) {
  try {
    await db.insert(auditLog).values({ actorId, action, entityId: entityId ?? null });
  } catch (e) {
    console.error("audit failed", e);
  }
}

export async function listAudit(limit = 200) {
  return db
    .select({ id: auditLog.id, action: auditLog.action, entityId: auditLog.entityId, at: auditLog.createdAt, actor: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}
