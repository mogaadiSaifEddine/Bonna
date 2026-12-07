import "server-only";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { templates } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";

export type Template = typeof templates.$inferSelect;

/** Predefined templates plus the viewer's own copies. */
export async function listTemplates(kind: Template["kind"], user: SessionUser): Promise<Template[]> {
  return db
    .select()
    .from(templates)
    .where(and(eq(templates.kind, kind), isNull(templates.deletedAt), or(isNull(templates.ownerId), eq(templates.ownerId, user.id))))
    .orderBy(asc(templates.ownerId), asc(templates.createdAt));
}

/** A template the viewer may use (predefined, or their own). */
export async function getUsableTemplate(id: string, user: SessionUser): Promise<Template | null> {
  const [t] = await db
    .select()
    .from(templates)
    .where(and(eq(templates.id, id), isNull(templates.deletedAt), or(isNull(templates.ownerId), eq(templates.ownerId, user.id))))
    .limit(1);
  return t ?? null;
}

/** Own copy, or any template for staff. */
export const canManage = (t: Template, user: SessionUser) => (t.ownerId ? t.ownerId === user.id : user.role === "admin");

/** Plain props for client components. */
export function templateView(t: Template, user: SessionUser, locale: string) {
  const pick = (m: Record<string, string> | null) => (m ? m[locale] || m.fr || Object.values(m)[0] || null : null);
  const cats = t.kind === "menu" ? ((t.data as { categories?: { items?: unknown[] }[] }).categories ?? []) : [];
  return {
    id: t.id,
    name: pick(t.name) ?? "—",
    names: t.name,
    data: t.kind === "menu" ? undefined : t.data,
    description: pick(t.description),
    owned: !!t.ownerId,
    manage: canManage(t, user),
    count: { categories: cats.length, items: cats.reduce((n, c) => n + (c.items?.length ?? 0), 0) },
  };
}
