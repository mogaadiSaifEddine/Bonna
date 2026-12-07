"use server";

import { eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { menuCategories, menuCategoryTranslations, menuItems, menuItemTranslations, templates } from "@/db/schema";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { qrColorsOk } from "@/lib/links";
import { linkTemplateData, menuTemplateData, nfcTemplateData, qrTemplateData, themeTemplateData } from "@/lib/templates";
import { ensureMenu, getMenuTree, restaurantEditAccess } from "@/server/menus";
import { canManage, getUsableTemplate } from "@/server/templates";
import { revalidatePublicMenu } from "@/server/menus";

export type TemplateResult = { ok: true; id?: string } | { ok: false; error: string };

async function run(fn: (user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>) => Promise<TemplateResult>): Promise<TemplateResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    const res = await fn(user);
    if (res.ok) {
      revalidatePath("/[locale]/compte", "layout");
      revalidatePath("/[locale]/admin", "layout");
    }
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}

const uuid = z.uuid();
const nameOf = (v: unknown) => {
  const s = z.string().trim().min(2).max(80).safeParse(v);
  return s.success ? { fr: s.data, ar: s.data, en: s.data } : null;
};

/** Scope of a new template: staff may publish predefined ones. */
const ownerFor = (user: { id: string; role: string }, predefined: unknown) => (predefined === true && user.role === "admin" ? null : user.id);

/** Copy → private, editable duplicate of any usable template. */
export async function copyTemplate(id: string): Promise<TemplateResult> {
  return run(async (user) => {
    if (!uuid.safeParse(id).success) return { ok: false, error: "validation" };
    const src = await getUsableTemplate(id, user);
    if (!src) return { ok: false, error: "not_found" };
    const suffix: Record<string, string> = { fr: " (copie)", ar: " (نسخة)", en: " (copy)" };
    const name = Object.fromEntries(Object.entries(src.name).map(([l, n]) => [l, `${n}${suffix[l] ?? " (copy)"}`]));
    const [row] = await db
      .insert(templates)
      .values({ kind: src.kind, ownerId: user.id, name, description: src.description, data: src.data, sourceId: src.ownerId ? src.sourceId : src.id })
      .returning({ id: templates.id });
    return { ok: true, id: row.id };
  });
}

export async function renameTemplate(id: string, name: unknown): Promise<TemplateResult> {
  return run(async (user) => {
    const n = nameOf(name);
    const t = uuid.safeParse(id).success ? await getUsableTemplate(id, user) : null;
    if (!n || !t) return { ok: false, error: !n ? "validation" : "not_found" };
    if (!canManage(t, user)) return { ok: false, error: "forbidden" };
    await db.update(templates).set({ name: n }).where(eq(templates.id, id));
    return { ok: true, id };
  });
}

export async function deleteTemplate(id: string): Promise<TemplateResult> {
  return run(async (user) => {
    const t = uuid.safeParse(id).success ? await getUsableTemplate(id, user) : null;
    if (!t) return { ok: false, error: "not_found" };
    if (!canManage(t, user)) return { ok: false, error: "forbidden" };
    await db.update(templates).set({ deletedAt: new Date() }).where(eq(templates.id, id));
    return { ok: true };
  });
}

/* -------------------------------- menu ---------------------------------- */

async function snapshotMenu(restaurantId: string) {
  const menu = await ensureMenu(restaurantId);
  const cats = await getMenuTree(menu.id);
  const parsed = menuTemplateData.safeParse({
    categories: cats
      .filter((c) => Object.keys(c.t).length > 0)
      .map((c) => ({
        t: c.t,
        items: c.items.map((i) => ({ t: i.t, priceMillimes: i.priceMillimes, tags: i.tags.filter((x) => (["spicy", "vegetarian", "vegan", "gluten_free", "new", "chef", "halal"] as string[]).includes(x)) })),
      })),
  });
  return parsed.success ? parsed.data : null;
}

/** Save a restaurant's current menu (text and prices, no photos) as a template. */
export async function saveMenuTemplate(input: { restaurantId: string; name: unknown; predefined?: boolean; replaceId?: string }): Promise<TemplateResult> {
  return run(async (user) => {
    if (!uuid.safeParse(input.restaurantId).success) return { ok: false, error: "validation" };
    const access = await restaurantEditAccess(user, input.restaurantId);
    const data = await snapshotMenu(access.restaurant.id);
    if (!data || data.categories.length === 0) return { ok: false, error: "empty_menu" };
    if (input.replaceId) {
      const t = uuid.safeParse(input.replaceId).success ? await getUsableTemplate(input.replaceId, user) : null;
      if (!t || t.kind !== "menu") return { ok: false, error: "not_found" };
      if (!canManage(t, user)) return { ok: false, error: "forbidden" };
      await db.update(templates).set({ data }).where(eq(templates.id, t.id));
      return { ok: true, id: t.id };
    }
    const name = nameOf(input.name);
    if (!name) return { ok: false, error: "validation" };
    const [row] = await db
      .insert(templates)
      .values({ kind: "menu", ownerId: ownerFor(user, input.predefined), name, data })
      .returning({ id: templates.id });
    return { ok: true, id: row.id };
  });
}

/** Adds the template's categories and items to the end of the restaurant's menu; everything stays editable. */
export async function applyMenuTemplate(restaurantId: string, templateId: string): Promise<TemplateResult> {
  return run(async (user) => {
    if (!uuid.safeParse(restaurantId).success || !uuid.safeParse(templateId).success) return { ok: false, error: "validation" };
    const { restaurant } = await restaurantEditAccess(user, restaurantId);
    const tpl = await getUsableTemplate(templateId, user);
    const data = tpl?.kind === "menu" ? menuTemplateData.safeParse(tpl.data) : null;
    if (!tpl || !data?.success) return { ok: false, error: "not_found" };
    const menu = await ensureMenu(restaurant.id);
    await db.transaction(async (tx) => {
      const [{ pos }] = await tx.select({ pos: max(menuCategories.position) }).from(menuCategories).where(eq(menuCategories.menuId, menu.id));
      let p = (pos ?? -1) + 1;
      for (const c of data.data.categories) {
        const [cat] = await tx.insert(menuCategories).values({ menuId: menu.id, position: p++ }).returning({ id: menuCategories.id });
        const ct = Object.entries(c.t).filter(([, v]) => v?.name).map(([locale, v]) => ({ categoryId: cat.id, locale, name: v!.name, description: v!.description ?? null }));
        if (ct.length) await tx.insert(menuCategoryTranslations).values(ct);
        let ip = 0;
        for (const it of c.items) {
          const [item] = await tx
            .insert(menuItems)
            .values({ categoryId: cat.id, position: ip++, priceMillimes: it.priceMillimes, tags: it.tags })
            .returning({ id: menuItems.id });
          const t = Object.entries(it.t).filter(([, v]) => v?.name).map(([locale, v]) => ({ itemId: item.id, locale, name: v!.name, description: v!.description ?? null }));
          if (t.length) await tx.insert(menuItemTranslations).values(t);
        }
      }
    });
    revalidatePublicMenu(restaurant.slug);
    return { ok: true };
  });
}

/* ------------------------ qr / link / nfc (plain data) ------------------------ */

const SCHEMAS = { qr: qrTemplateData, link: linkTemplateData, nfc: nfcTemplateData, theme: themeTemplateData } as const;

async function saveSimple(kind: keyof typeof SCHEMAS, input: { name?: unknown; data: unknown; predefined?: boolean; replaceId?: string }): Promise<TemplateResult> {
  return run(async (user) => {
    const data = SCHEMAS[kind].safeParse(input.data);
    if (!data.success) return { ok: false, error: "validation" };
    if (kind === "qr") {
      const q = data.data as z.infer<typeof qrTemplateData>;
      if (!qrColorsOk(q.fg, q.bg)) return { ok: false, error: "contrast" };
    }
    if (input.replaceId) {
      const t = uuid.safeParse(input.replaceId).success ? await getUsableTemplate(input.replaceId, user) : null;
      if (!t || t.kind !== kind) return { ok: false, error: "not_found" };
      if (!canManage(t, user)) return { ok: false, error: "forbidden" };
      await db.update(templates).set({ data: data.data }).where(eq(templates.id, t.id));
      return { ok: true, id: t.id };
    }
    const name = nameOf(input.name);
    if (!name) return { ok: false, error: "validation" };
    const [row] = await db.insert(templates).values({ kind, ownerId: ownerFor(user, input.predefined), name, data: data.data }).returning({ id: templates.id });
    return { ok: true, id: row.id };
  });
}

type Save = { name?: unknown; data: unknown; predefined?: boolean; replaceId?: string };
export async function saveQrTemplate(input: Save) { return saveSimple("qr", input); }
export async function saveLinkTemplate(input: Save) { return saveSimple("link", input); }
export async function saveNfcTemplate(input: Save) { return saveSimple("nfc", input); }
export async function saveThemeTemplate(input: Save) { return saveSimple("theme", input); }
