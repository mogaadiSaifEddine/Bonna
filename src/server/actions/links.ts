"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { restaurants, shortLinks } from "@/db/schema";
import { assertRole, AuthError } from "@/lib/auth/session";
import { appUrl } from "@/lib/env";
import { CODE_RE, defaultTarget, LINK_KINDS, randomCode } from "@/lib/links";
import { cleanText } from "@/lib/validation";

export type LinkResult = { ok: true; id?: string } | { ok: false; error: string };

async function staff(fn: (userId: string) => Promise<LinkResult>): Promise<LinkResult> {
  try {
    const user = await assertRole(["admin", "designer"]);
    const res = await fn(user.id);
    if (res.ok) {
      revalidatePath("/[locale]/admin/liens", "layout");
      revalidatePath("/[locale]/admin/restaurants", "layout");
      revalidatePath("/[locale]/compte", "layout");
    }
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

const target = z.url({ protocol: /^https?$/ }).max(2000);
const optional = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (v === "" || v == null ? undefined : v), s.optional());

const createSchema = z.object({
  restaurantId: optional(z.uuid()),
  kind: z.enum(LINK_KINDS),
  code: optional(z.string().trim().toLowerCase().regex(CODE_RE)),
  targetUrl: optional(target),
  label: optional(cleanText(120)),
});

export async function createLink(input: unknown): Promise<LinkResult> {
  return staff(async (userId) => {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
    const d = parsed.data;
    const [r] = d.restaurantId ? await db.select().from(restaurants).where(eq(restaurants.id, d.restaurantId)).limit(1) : [];
    if (d.restaurantId && !r) return { ok: false, error: "not_found" };
    if (!r && d.kind !== "url") return { ok: false, error: "restaurant_required" };

    // Codes are never reused (the unique index includes deleted links): printed QR codes must not change meaning.
    let code = d.code;
    if (code) {
      const [clash] = await db.select({ id: shortLinks.id }).from(shortLinks).where(eq(shortLinks.code, code)).limit(1);
      if (clash) return { ok: false, error: "code_taken" };
    } else {
      for (let i = 0; i < 10 && !code; i++) {
        const c = randomCode(6);
        const [clash] = await db.select({ id: shortLinks.id }).from(shortLinks).where(eq(shortLinks.code, c)).limit(1);
        if (!clash) code = c;
      }
      if (!code) return { ok: false, error: "generic" };
    }
    const targetUrl = d.targetUrl ?? (r ? defaultTarget(d.kind, r, appUrl(), code) : null);
    if (!targetUrl) return { ok: false, error: d.kind === "review" ? "no_place_id" : "target_required" };
    if (d.kind === "wifi" && !r?.wifiSsid) return { ok: false, error: "no_wifi" };

    const [row] = await db
      .insert(shortLinks)
      .values({ code, restaurantId: r?.id ?? null, kind: d.kind, targetUrl, label: d.label ?? null, createdById: userId })
      .returning({ id: shortLinks.id });
    return { ok: true, id: row.id };
  });
}

/** Changing the target is the point of dynamic links: printed codes keep working. */
export async function updateLink(input: unknown): Promise<LinkResult> {
  return staff(async () => {
    const parsed = z
      .object({ id: z.uuid(), targetUrl: target, label: optional(cleanText(120)), active: z.boolean() })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
    const { id, ...rest } = parsed.data;
    const [row] = await db
      .update(shortLinks)
      .set({ ...rest, label: rest.label ?? null })
      .where(and(eq(shortLinks.id, id), isNull(shortLinks.deletedAt)))
      .returning({ id: shortLinks.id });
    return row ? { ok: true, id } : { ok: false, error: "not_found" };
  });
}

export async function deleteLink(id: string): Promise<LinkResult> {
  return staff(async () => {
    if (!z.uuid().safeParse(id).success) return { ok: false, error: "validation" };
    await db.update(shortLinks).set({ deletedAt: new Date(), active: false }).where(eq(shortLinks.id, id));
    return { ok: true };
  });
}
