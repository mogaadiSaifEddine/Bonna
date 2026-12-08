"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  menuCategories, menuCategoryTranslations, menuItems, menuItemTranslations, menuSpecials, restaurants, type LocalizedText,
} from "@/db/schema";
import { menuLocales, type MenuLocale } from "@/i18n/routing";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { PLAN_FEATURES, publishedLanguages } from "@/lib/menu-plans";
import {
  chunkJobs, collectUnits, draftUnits, groupApply, isMenuLocale, planJobs, reviewRows, translateChunks, type ReviewRow,
} from "@/lib/menu-translate";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/server/audit";
import { ensureMenu, restaurantEditAccess, revalidatePublicMenu, type EditAccess, type Menu } from "@/server/menus";
import { aiTranslateEnabled, claudeCallModel, loadSnapshot, logAiUsage } from "@/server/menu-translate";

type Fail = { ok: false; error: string };

/** Full-menu runs per restaurant per day, and per-item runs (item dialog button). */
const MENU_RUNS_PER_DAY = 5;
const ITEM_RUNS_PER_DAY = 150;
const DAY = 24 * 60 * 60;
/** Upper bound on requests in one full-menu run (≈ 9 000 chars × targets each), so a run fits in maxDuration. */
const MAX_CHUNKS = 16;

async function withTranslateAccess<R>(restaurantId: unknown, fn: (a: EditAccess, userId: string, menu: Menu) => Promise<R | Fail>): Promise<R | Fail> {
  try {
    if (!z.uuid().safeParse(restaurantId).success) return { ok: false, error: "validation" };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    const access = await restaurantEditAccess(user, restaurantId as string);
    if (!access.staff && !PLAN_FEATURES[access.plan].structured) return { ok: false, error: "plan_limit" };
    if (!aiTranslateEnabled()) return { ok: false, error: "ai_disabled" };
    return await fn(access, user.id, await ensureMenu(access.restaurant.id));
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

/** Languages the menu publishes (plan-limited for owners; staff see what the menu chose). Default first. */
function menuLanguages({ staff, plan }: EditAccess, menu: Menu): MenuLocale[] {
  if (!staff) return publishedLanguages(plan, menu.languages, menu.defaultLanguage);
  const list = menu.languages.filter(isMenuLocale);
  const def = isMenuLocale(menu.defaultLanguage) ? menu.defaultLanguage : (list[0] ?? "fr");
  return [def, ...list.filter((l) => l !== def)];
}

/* ------------------------------ full menu: propose ------------------------------ */

const proposeSchema = z.object({
  source: z.enum(menuLocales),
  targets: z.array(z.enum(menuLocales)).min(1).max(menuLocales.length),
  mode: z.enum(["missing", "overwrite"]),
});

export type ProposeResult = { ok: true; rows: ReviewRow[]; failedChunks: number } | Fail;

/** Runs the AI translation and returns proposals for review. Saves nothing. */
export async function proposeMenuTranslations(input: { restaurantId: string; source: string; targets: string[]; mode: string }): Promise<ProposeResult> {
  return withTranslateAccess<ProposeResult>(input.restaurantId, async (access, userId, menu) => {
    const parsed = proposeSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "validation" };
    const { source, mode } = parsed.data;
    const langs = menuLanguages(access, menu);
    const targets = [...new Set(parsed.data.targets)].filter((l) => l !== source);
    if (!langs.includes(source) || targets.length === 0 || targets.some((l) => !langs.includes(l))) return { ok: false, error: "translate_languages" };

    const snapshot = await loadSnapshot(access.restaurant, menu.id);
    const jobs = planJobs(collectUnits(snapshot, menu.defaultLanguage), source, targets, mode);
    if (jobs.length === 0) return { ok: true, rows: [], failedChunks: 0 };
    const chunks = chunkJobs(jobs);
    if (chunks.length > MAX_CHUNKS) return { ok: false, error: "translate_too_large" };

    const rl = await rateLimit("ai-translate-menu", access.restaurant.id, MENU_RUNS_PER_DAY, DAY);
    if (!rl.ok) return { ok: false, error: "ai_rate_limited" };

    const res = await translateChunks(chunks, source, snapshot.restaurantName, claudeCallModel, { concurrency: 4 });
    const status = res.proposals.length === 0 ? (res.refused ? "error:refused" : "error:failed") : res.failedChunks ? "partial" : "ok";
    await logAiUsage({ restaurantId: access.restaurant.id, userId, feature: "menu_translate", usage: res.usage, status });
    if (res.proposals.length === 0) return { ok: false, error: res.refused ? "ai_refused" : "ai_failed" };
    return { ok: true, rows: reviewRows(jobs, res.proposals), failedChunks: res.failedChunks };
  });
}

/* ------------------------------ full menu: apply ------------------------------- */

const applySchema = z.array(
  z.object({
    key: z.string().max(100),
    lang: z.enum(menuLocales),
    text: z.string().max(2000),
    edited: z.boolean().optional(),
  }),
).min(1).max(5000);

export type ApplyResult = { ok: true; applied: number; skipped: number } | Fail;

const mergeText = (prev: LocalizedText | null | undefined, patch: Map<MenuLocale, string>): LocalizedText => {
  const next: LocalizedText = { ...(prev ?? {}) };
  for (const [l, v] of patch) next[l] = v;
  return next;
};

/** Saves the rows the owner selected (possibly edited), in one transaction. */
export async function applyMenuTranslations(input: { restaurantId: string; rows: unknown }): Promise<ApplyResult> {
  return withTranslateAccess<ApplyResult>(input.restaurantId, async (access, userId, menu) => {
    const parsed = applySchema.safeParse(input.rows);
    if (!parsed.success) return { ok: false, error: "validation" };
    const langs = new Set<string>(menuLanguages(access, menu));
    if (parsed.data.some((r) => !langs.has(r.lang))) return { ok: false, error: "translate_languages" };
    const { plan, rejected } = groupApply(parsed.data);
    let skipped = rejected;
    let applied = 0;
    const rid = access.restaurant.id;

    // Tenant scoping: only ids that belong to this restaurant's menu are written.
    const catIds = [...plan.categories.keys()];
    const itemIds = [...plan.items.keys()];
    const specialIds = [...plan.specials.keys()];
    const [ownCats, ownItems, ownSpecials] = await Promise.all([
      catIds.length
        ? db.select({ id: menuCategories.id }).from(menuCategories).where(and(eq(menuCategories.menuId, menu.id), inArray(menuCategories.id, catIds)))
        : [],
      itemIds.length
        ? db
            .select({ id: menuItems.id })
            .from(menuItems)
            .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
            .where(and(eq(menuCategories.menuId, menu.id), isNull(menuItems.deletedAt), inArray(menuItems.id, itemIds)))
        : [],
      specialIds.length
        ? db.select({ id: menuSpecials.id }).from(menuSpecials).where(and(eq(menuSpecials.restaurantId, rid), inArray(menuSpecials.id, specialIds)))
        : [],
    ]);
    const okCats = new Set(ownCats.map((r) => r.id));
    const okItems = new Set(ownItems.map((r) => r.id));
    const okSpecials = new Set(ownSpecials.map((r) => r.id));
    const countFields = (m: Map<MenuLocale, { name?: string; description?: string }>) =>
      [...m.values()].reduce((n, p) => n + (p.name ? 1 : 0) + (p.description ? 1 : 0), 0);
    for (const [id, m] of plan.categories) if (!okCats.has(id)) { skipped += countFields(m); plan.categories.delete(id); }
    for (const [id, m] of plan.items) if (!okItems.has(id)) { skipped += countFields(m); plan.items.delete(id); }
    for (const [id, m] of plan.specials) if (!okSpecials.has(id)) { skipped += countFields(m); plan.specials.delete(id); }

    await db.transaction(async (tx) => {
      // Category & item translation rows (upsert; a description alone needs an existing name).
      const upsertRows = async (kind: "category" | "item") => {
        const patches = kind === "category" ? plan.categories : plan.items;
        if (patches.size === 0) return;
        const ids = [...patches.keys()];
        const existing = kind === "category"
          ? (await tx.select().from(menuCategoryTranslations).where(inArray(menuCategoryTranslations.categoryId, ids))).map((r) => ({ id: r.categoryId, ...r }))
          : (await tx.select().from(menuItemTranslations).where(inArray(menuItemTranslations.itemId, ids))).map((r) => ({ id: r.itemId, ...r }));
        const prev = new Map(existing.map((r) => [`${r.id}|${r.locale}`, r]));
        for (const [id, perLang] of patches) {
          for (const [locale, p] of perLang) {
            const old = prev.get(`${id}|${locale}`);
            const name = p.name ?? old?.name;
            if (!name) { skipped += p.description ? 1 : 0; continue; }
            const description = p.description ?? old?.description ?? null;
            const machineTranslated = !p.edited;
            if (kind === "category") {
              await tx.insert(menuCategoryTranslations).values({ categoryId: id, locale, name, description, machineTranslated })
                .onConflictDoUpdate({ target: [menuCategoryTranslations.categoryId, menuCategoryTranslations.locale], set: { name, description, machineTranslated } });
            } else {
              await tx.insert(menuItemTranslations).values({ itemId: id, locale, name, description, machineTranslated })
                .onConflictDoUpdate({ target: [menuItemTranslations.itemId, menuItemTranslations.locale], set: { name, description, machineTranslated } });
            }
            applied += (p.name ? 1 : 0) + (p.description ? 1 : 0);
          }
        }
      };
      await upsertRows("category");
      await upsertRows("item");

      // Daily specials (localized jsonb).
      if (plan.specials.size) {
        const rows = await tx.select().from(menuSpecials).where(and(eq(menuSpecials.restaurantId, rid), inArray(menuSpecials.id, [...plan.specials.keys()])));
        for (const s of rows) {
          const perLang = plan.specials.get(s.id)!;
          const name = { ...s.name };
          const description: LocalizedText = { ...(s.description ?? {}) };
          for (const [l, p] of perLang) {
            if (p.name) { name[l] = p.name; applied++; }
            if (p.description) { description[l] = p.description; applied++; }
          }
          await tx.update(menuSpecials).set({ name, description }).where(eq(menuSpecials.id, s.id));
        }
      }

      // Restaurant tagline / about text.
      if (plan.tagline.size || plan.about.size) {
        const [r] = await tx.select({ tagline: restaurants.tagline, about: restaurants.about }).from(restaurants).where(eq(restaurants.id, rid)).limit(1);
        const set: Partial<typeof restaurants.$inferInsert> = {};
        if (plan.tagline.size) set.tagline = mergeText(r?.tagline, plan.tagline);
        if (plan.about.size) set.about = { text: mergeText(r?.about?.text, plan.about), imageUploadId: r?.about?.imageUploadId ?? null };
        await tx.update(restaurants).set(set).where(eq(restaurants.id, rid));
        applied += plan.tagline.size + plan.about.size;
      }
    });

    revalidatePublicMenu(access.restaurant.slug);
    revalidatePath("/[locale]/admin/restaurants", "layout");
    revalidatePath("/[locale]/compte", "layout");
    await audit(userId, `menu.translate.apply:${applied}`, rid);
    return { ok: true, applied, skipped };
  });
}

/* --------------------------------- one item ----------------------------------- */

const draftSchema = z.object({
  source: z.enum(menuLocales).optional(),
  categoryName: z.string().max(120).optional(),
  t: z.partialRecord(z.enum(menuLocales), z.object({ name: z.string().max(120), description: z.string().max(500).nullable().optional() })),
});

export type DraftResult = { ok: true; t: Partial<Record<MenuLocale, { name?: string; description?: string }>> } | Fail;

/** Fills the missing languages of an item being edited (nothing is saved; the form shows the result). */
export async function translateItemDraft(input: { restaurantId: string; source?: string; categoryName?: string; t: unknown }): Promise<DraftResult> {
  return withTranslateAccess<DraftResult>(input.restaurantId, async (access, userId, menu) => {
    const parsed = draftSchema.safeParse({ source: input.source, categoryName: input.categoryName, t: input.t });
    if (!parsed.success) return { ok: false, error: "validation" };
    const langs = menuLanguages(access, menu);
    const t = parsed.data.t;
    const hasName = (l: MenuLocale) => !!t[l]?.name?.trim();
    const source = [parsed.data.source, menu.defaultLanguage, ...langs].find((l): l is MenuLocale => !!l && isMenuLocale(l) && langs.includes(l) && hasName(l));
    if (!source) return { ok: false, error: "name_required" };
    const jobs = planJobs(draftUnits(t, source, parsed.data.categoryName), source, langs, "missing");
    if (jobs.length === 0) return { ok: true, t: {} };

    const rl = await rateLimit("ai-translate-item", access.restaurant.id, ITEM_RUNS_PER_DAY, DAY);
    if (!rl.ok) return { ok: false, error: "ai_rate_limited" };

    const res = await translateChunks(chunkJobs(jobs), source, access.restaurant.name, claudeCallModel);
    await logAiUsage({
      restaurantId: access.restaurant.id, userId, feature: "item_translate", usage: res.usage,
      status: res.proposals.length === 0 ? (res.refused ? "error:refused" : "error:failed") : res.failedChunks ? "partial" : "ok",
    });
    if (res.proposals.length === 0) return { ok: false, error: res.refused ? "ai_refused" : "ai_failed" };
    const out: Partial<Record<MenuLocale, { name?: string; description?: string }>> = {};
    for (const p of res.proposals) {
      const field = p.key === "draft:name" ? "name" : "description";
      out[p.lang] = { ...out[p.lang], [field]: p.text };
    }
    return { ok: true, t: out };
  });
}

