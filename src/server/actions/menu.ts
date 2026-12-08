"use server";

import { and, eq, inArray, isNull, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  MENU_TAGS, menuCategories, menuCategoryTranslations, menuItems, menuItemTranslations, menus, restaurants,
} from "@/db/schema";
import { menuLocales } from "@/i18n/routing";
import { GOVERNORATES } from "@/lib/data/governorates";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { keepMachineFlag } from "@/lib/menu-translate";
import { slugify } from "@/lib/slug";
import { DOC_TYPES, IMAGE_TYPES, saveUpload, UploadError } from "@/lib/uploads";
import { cleanText, tnPhone } from "@/lib/validation";
import { ensureMenu, restaurantEditAccess, revalidatePublicMenu, type EditAccess } from "@/server/menus";
import { parseItemExtras, writeItemExtras } from "@/server/menu-options";

export type MenuResult = { ok: true; id?: string } | { ok: false; error: string };

async function withEdit(restaurantId: unknown, fn: (a: EditAccess, userId: string) => Promise<MenuResult>): Promise<MenuResult> {
  try {
    if (!z.uuid().safeParse(restaurantId).success) return { ok: false, error: "validation" };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    const access = await restaurantEditAccess(user, restaurantId as string);
    const res = await fn(access, user.id);
    if (res.ok) revalidateRestaurant(access.restaurant.slug);
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    if (e instanceof UploadError) return { ok: false, error: e.code };
    throw e;
  }
}

/** Public menu (all languages) + editors. */
function revalidateRestaurant(slug: string) {
  revalidatePublicMenu(slug);
  revalidatePath("/[locale]/admin/restaurants", "layout");
  revalidatePath("/[locale]/compte", "layout");
}

const fileOf = (fd: FormData, key: string) => {
  const f = fd.get(key);
  return f instanceof File && f.size > 0 ? f : null;
};

/* ------------------------------- profile -------------------------------- */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const optional = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (v === "" || v == null ? undefined : v), s.optional());
const url = z.url({ protocol: /^https?$/ }).max(300);
const hm = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** "08:00-15:00, 18:00-23:30" → [{open, close}…]; "" → closed. */
const hoursField = z.string().max(60).transform((s, ctx) => {
  const ranges = s.split(",").map((r) => r.trim()).filter(Boolean);
  const out: { open: string; close: string }[] = [];
  for (const r of ranges) {
    const [open, close] = r.split("-").map((x) => x.trim());
    if (!hm.test(open ?? "") || !hm.test(close ?? "")) {
      ctx.addIssue({ code: "custom", message: "hours" });
      return z.NEVER;
    }
    out.push({ open, close });
  }
  return out;
});

const profileSchema = z.object({
  name: cleanText(80).pipe(z.string().min(2)),
  slug: optional(z.string().max(48)),
  tagline: z.partialRecord(z.enum(menuLocales), cleanText(140)),
  primaryColor: hex,
  accentColor: hex,
  address: optional(cleanText(200)),
  city: optional(cleanText(80)),
  governorate: optional(z.enum(GOVERNORATES.map((g) => g.code) as [string, ...string[]])),
  phone: optional(tnPhone),
  whatsapp: optional(tnPhone),
  wifiSsid: optional(cleanText(64)),
  wifiPassword: optional(cleanText(64)),
  wifiSecurity: z.enum(["WPA", "WEP", "nopass"]),
  instagram: optional(url),
  facebook: optional(url),
  tiktok: optional(url),
  website: optional(url),
  googlePlaceId: optional(z.string().trim().regex(/^[A-Za-z0-9_-]{10,200}$/)),
  hours: z.record(z.enum(DAYS), hoursField),
});

export async function updateRestaurantProfile(formData: FormData): Promise<MenuResult> {
  return withEdit(formData.get("restaurantId"), async ({ restaurant, staff }, userId) => {
    const raw = Object.fromEntries(formData.entries());
    const parsed = profileSchema.safeParse({
      ...raw,
      tagline: Object.fromEntries(menuLocales.map((l) => [l, formData.get(`tagline.${l}`) ?? ""]).filter(([, v]) => v !== "")),
      hours: Object.fromEntries(DAYS.map((d) => [d, formData.get(`hours.${d}`) ?? ""])),
    });
    if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
    const d = parsed.data;

    let slug = restaurant.slug;
    if (staff && d.slug && slugify(d.slug) !== restaurant.slug) {
      slug = slugify(d.slug);
      const [clash] = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, slug)).limit(1);
      if (clash || slug.length < 3) return { ok: false, error: "slug_taken" };
    }

    const img = async (key: string) => {
      const f = fileOf(formData, key);
      if (!f) return undefined;
      const up = await saveUpload({ file: f, kind: key === "logo" ? "logo" : "restaurant_image", visibility: "public", ownerUserId: userId, allowed: IMAGE_TYPES, optimizeImage: { maxWidth: key === "logo" ? 512 : 1600 } });
      return up.id;
    };
    const logo = await img("logo");
    const cover = await img("cover");

    const hours = Object.fromEntries(Object.entries(d.hours).filter(([, v]) => v.length > 0));
    await db
      .update(restaurants)
      .set({
        name: d.name,
        slug,
        tagline: d.tagline,
        primaryColor: d.primaryColor,
        accentColor: d.accentColor,
        address: d.address ?? null,
        city: d.city ?? null,
        governorate: d.governorate ?? null,
        phone: d.phone ?? null,
        whatsapp: d.whatsapp ?? null,
        wifiSsid: d.wifiSsid ?? null,
        wifiPassword: d.wifiPassword ?? null,
        wifiSecurity: d.wifiSecurity,
        socials: { instagram: d.instagram, facebook: d.facebook, tiktok: d.tiktok, website: d.website },
        googlePlaceId: d.googlePlaceId ?? null,
        openingHours: hours,
        logoUploadId: formData.get("removeLogo") === "on" ? null : (logo ?? restaurant.logoUploadId),
        coverUploadId: formData.get("removeCover") === "on" ? null : (cover ?? restaurant.coverUploadId),
      })
      .where(eq(restaurants.id, restaurant.id));
    if (slug !== restaurant.slug) revalidateRestaurant(restaurant.slug);
    return { ok: true };
  });
}

/* ---------------------------- menu settings ----------------------------- */

const settingsSchema = z
  .object({
    languages: z.array(z.enum(menuLocales)).min(1),
    defaultLanguage: z.enum(menuLocales),
    lunchStart: optional(z.string().regex(hm)),
    lunchEnd: optional(z.string().regex(hm)),
    dinnerStart: optional(z.string().regex(hm)),
    dinnerEnd: optional(z.string().regex(hm)),
    published: z.boolean(),
  })
  .refine((s) => s.languages.includes(s.defaultLanguage), { path: ["defaultLanguage"] });

export async function updateMenuSettings(formData: FormData): Promise<MenuResult> {
  return withEdit(formData.get("restaurantId"), async ({ restaurant, plan, staff }, userId) => {
    const parsed = settingsSchema.safeParse({
      languages: formData.getAll("languages"),
      defaultLanguage: formData.get("defaultLanguage"),
      lunchStart: formData.get("lunchStart"),
      lunchEnd: formData.get("lunchEnd"),
      dinnerStart: formData.get("dinnerStart"),
      dinnerEnd: formData.get("dinnerEnd"),
      published: formData.get("published") === "on",
    });
    if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
    const allowed = new Set<string>(PLAN_FEATURES[plan].languages);
    if (!staff && parsed.data.languages.some((l) => !allowed.has(l))) return { ok: false, error: "plan_limit" };
    const menu = await ensureMenu(restaurant.id);
    const f = fileOf(formData, "menuFile");
    const menuFile = f
      ? (await saveUpload({ file: f, kind: "menu_file", visibility: "public", ownerUserId: userId, allowed: DOC_TYPES, maxBytes: 10 * 1024 * 1024 })).id
      : undefined;
    await db
      .update(menus)
      .set({
        ...parsed.data,
        lunchStart: parsed.data.lunchStart ?? null,
        lunchEnd: parsed.data.lunchEnd ?? null,
        dinnerStart: parsed.data.dinnerStart ?? null,
        dinnerEnd: parsed.data.dinnerEnd ?? null,
        menuFileUploadId: formData.get("removeMenuFile") === "on" ? null : (menuFile ?? menu.menuFileUploadId),
      })
      .where(eq(menus.id, menu.id));
    return { ok: true };
  });
}

/* ------------------------------ categories ------------------------------ */

const tSchema = z.partialRecord(
  z.enum(menuLocales),
  z.object({ name: cleanText(120), description: cleanText(500).optional().default("") }),
);

async function menuFor(restaurantId: string) {
  return ensureMenu(restaurantId);
}

async function categoryInMenu(categoryId: string, menuId: string) {
  const [c] = await db
    .select({ id: menuCategories.id })
    .from(menuCategories)
    .where(and(eq(menuCategories.id, categoryId), eq(menuCategories.menuId, menuId)))
    .limit(1);
  return !!c;
}

async function writeCategoryT(tx: Pick<typeof db, "select" | "insert" | "delete">, categoryId: string, t: z.infer<typeof tSchema>) {
  const prev = await tx.select().from(menuCategoryTranslations).where(eq(menuCategoryTranslations.categoryId, categoryId));
  await tx.delete(menuCategoryTranslations).where(eq(menuCategoryTranslations.categoryId, categoryId));
  const rows = Object.entries(t)
    .filter(([, v]) => v.name)
    .map(([locale, v]) => {
      const next = { name: v.name, description: v.description || null };
      // A human save clears the "auto" (machine-translated) mark unless that text is unchanged.
      return { categoryId, locale, ...next, machineTranslated: keepMachineFlag(prev.find((p) => p.locale === locale), next) };
    });
  if (rows.length) await tx.insert(menuCategoryTranslations).values(rows);
}

const needsDefaultName = (t: z.infer<typeof tSchema>, def: string) => !t[def as keyof typeof t]?.name;

export async function saveCategory(input: { restaurantId: string; id?: string; t: unknown; active?: boolean; suggestDefault?: boolean }): Promise<MenuResult> {
  return withEdit(input.restaurantId, async ({ restaurant }) => {
    const t = tSchema.safeParse(input.t);
    if (!t.success) return { ok: false, error: "validation" };
    const menu = await menuFor(restaurant.id);
    if (needsDefaultName(t.data, menu.defaultLanguage)) return { ok: false, error: "name_required" };
    if (input.id) {
      if (!z.uuid().safeParse(input.id).success || !(await categoryInMenu(input.id, menu.id))) return { ok: false, error: "not_found" };
      const id = input.id;
      await db.transaction(async (tx) => {
        if (typeof input.active === "boolean") await tx.update(menuCategories).set({ active: input.active }).where(eq(menuCategories.id, id));
        if (typeof input.suggestDefault === "boolean") await tx.update(menuCategories).set({ suggestDefault: input.suggestDefault }).where(eq(menuCategories.id, id));
        await writeCategoryT(tx, id, t.data);
      });
      return { ok: true, id };
    }
    const [{ pos }] = await db.select({ pos: max(menuCategories.position) }).from(menuCategories).where(eq(menuCategories.menuId, menu.id));
    const id = await db.transaction(async (tx) => {
      const [c] = await tx.insert(menuCategories).values({ menuId: menu.id, position: (pos ?? -1) + 1, suggestDefault: input.suggestDefault === true }).returning({ id: menuCategories.id });
      await writeCategoryT(tx, c.id, t.data);
      return c.id;
    });
    return { ok: true, id };
  });
}

export async function setCategoryActive(restaurantId: string, categoryId: string, active: boolean): Promise<MenuResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    const menu = await menuFor(restaurant.id);
    if (!z.uuid().safeParse(categoryId).success || !(await categoryInMenu(categoryId, menu.id))) return { ok: false, error: "not_found" };
    await db.update(menuCategories).set({ active: !!active }).where(eq(menuCategories.id, categoryId));
    return { ok: true };
  });
}

export async function deleteCategory(restaurantId: string, categoryId: string): Promise<MenuResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    const menu = await menuFor(restaurant.id);
    if (!z.uuid().safeParse(categoryId).success || !(await categoryInMenu(categoryId, menu.id))) return { ok: false, error: "not_found" };
    await db.delete(menuCategories).where(eq(menuCategories.id, categoryId));
    return { ok: true };
  });
}

export async function reorderCategories(restaurantId: string, ids: string[]): Promise<MenuResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    const parsed = z.array(z.uuid()).max(200).safeParse(ids);
    if (!parsed.success) return { ok: false, error: "validation" };
    const menu = await menuFor(restaurant.id);
    const own = await db.select({ id: menuCategories.id }).from(menuCategories).where(eq(menuCategories.menuId, menu.id));
    const ownSet = new Set(own.map((c) => c.id));
    if (parsed.data.length !== ownSet.size || parsed.data.some((id) => !ownSet.has(id))) return { ok: false, error: "validation" };
    await db.transaction(async (tx) => {
      for (const [i, id] of parsed.data.entries()) await tx.update(menuCategories).set({ position: i }).where(eq(menuCategories.id, id));
    });
    return { ok: true };
  });
}

/* --------------------------------- items -------------------------------- */

const money = z.number().int().min(0).max(100_000_000).nullable();
const itemSchema = z.object({
  categoryId: z.uuid(),
  t: tSchema,
  priceMillimes: money,
  priceLunchMillimes: money.optional().default(null),
  priceDinnerMillimes: money.optional().default(null),
  tags: z.array(z.enum(MENU_TAGS)).max(MENU_TAGS.length).default([]),
  available: z.boolean().default(true),
  /** Languages just filled by the dialog's AI "Translate" button and left as proposed (kept marked "auto"). */
  autoLocales: z.array(z.enum(menuLocales)).max(menuLocales.length).default([]),
});

async function itemInMenu(itemId: string, menuId: string) {
  const [row] = await db
    .select({ id: menuItems.id, photoUploadId: menuItems.photoUploadId })
    .from(menuItems)
    .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
    .where(and(eq(menuItems.id, itemId), eq(menuCategories.menuId, menuId), isNull(menuItems.deletedAt)))
    .limit(1);
  return row ?? null;
}

/**
 * `extras` (options, allergens, suggestions; see server/menu-options.ts) is optional: callers
 * that leave it out don't touch those fields.
 */
export async function saveItem(input: { restaurantId: string; id?: string; data: unknown; extras?: unknown }): Promise<MenuResult> {
  return withEdit(input.restaurantId, async ({ restaurant, plan, staff }) => {
    const parsed = itemSchema.safeParse(input.data);
    if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
    const d = parsed.data;
    const menu = await menuFor(restaurant.id);
    if (needsDefaultName(d.t, menu.defaultLanguage)) return { ok: false, error: "name_required" };
    if (!(await categoryInMenu(d.categoryId, menu.id))) return { ok: false, error: "not_found" };
    const extras = await parseItemExtras(input.extras, { menuId: menu.id, defaultLanguage: menu.defaultLanguage, itemId: input.id });
    if (!extras.ok) return extras;
    if (!staff && !PLAN_FEATURES[plan].timePrices) {
      d.priceLunchMillimes = null;
      d.priceDinnerMillimes = null;
    }
    const values = {
      categoryId: d.categoryId,
      priceMillimes: d.priceMillimes,
      priceLunchMillimes: d.priceLunchMillimes,
      priceDinnerMillimes: d.priceDinnerMillimes,
      tags: d.tags,
      available: d.available,
      unavailableUntil: d.available ? null : undefined,
    };
    const writeT = async (tx: Pick<typeof db, "select" | "insert" | "delete">, itemId: string) => {
      const prev = await tx.select().from(menuItemTranslations).where(eq(menuItemTranslations.itemId, itemId));
      await tx.delete(menuItemTranslations).where(eq(menuItemTranslations.itemId, itemId));
      const rows = Object.entries(d.t)
        .filter(([, v]) => v.name)
        .map(([locale, v]) => {
          const next = { name: v.name, description: v.description || null };
          const auto = d.autoLocales.includes(locale as (typeof menuLocales)[number]);
          return { itemId, locale, ...next, machineTranslated: keepMachineFlag(prev.find((p) => p.locale === locale), next, auto) };
        });
      if (rows.length) await tx.insert(menuItemTranslations).values(rows);
    };

    if (input.id) {
      if (!z.uuid().safeParse(input.id).success || !(await itemInMenu(input.id, menu.id))) return { ok: false, error: "not_found" };
      const id = input.id;
      await db.transaction(async (tx) => {
        await tx.update(menuItems).set(values).where(eq(menuItems.id, id));
        await writeT(tx, id);
        await writeItemExtras(tx, id, extras.extras);
      });
      return { ok: true, id };
    }
    const [{ pos }] = await db
      .select({ pos: max(menuItems.position) })
      .from(menuItems)
      .where(and(eq(menuItems.categoryId, d.categoryId), isNull(menuItems.deletedAt)));
    const id = await db.transaction(async (tx) => {
      const [row] = await tx.insert(menuItems).values({ ...values, position: (pos ?? -1) + 1 }).returning({ id: menuItems.id });
      await writeT(tx, row.id);
      await writeItemExtras(tx, row.id, extras.extras);
      return row.id;
    });
    return { ok: true, id };
  });
}

/** Quick toggle from the editor list ("sold out today"). */
export async function setItemAvailable(restaurantId: string, itemId: string, available: boolean): Promise<MenuResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    const menu = await menuFor(restaurant.id);
    if (!z.uuid().safeParse(itemId).success || !(await itemInMenu(itemId, menu.id))) return { ok: false, error: "not_found" };
    await db.update(menuItems).set({ available: !!available, unavailableUntil: null }).where(eq(menuItems.id, itemId));
    return { ok: true };
  });
}

export async function deleteItem(restaurantId: string, itemId: string): Promise<MenuResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    const menu = await menuFor(restaurant.id);
    if (!z.uuid().safeParse(itemId).success || !(await itemInMenu(itemId, menu.id))) return { ok: false, error: "not_found" };
    await db.update(menuItems).set({ deletedAt: new Date() }).where(eq(menuItems.id, itemId));
    return { ok: true };
  });
}

export async function reorderItems(restaurantId: string, categoryId: string, ids: string[]): Promise<MenuResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    const parsed = z.object({ categoryId: z.uuid(), ids: z.array(z.uuid()).max(500) }).safeParse({ categoryId, ids });
    if (!parsed.success) return { ok: false, error: "validation" };
    const menu = await menuFor(restaurant.id);
    if (!(await categoryInMenu(categoryId, menu.id))) return { ok: false, error: "not_found" };
    const own = await db
      .select({ id: menuItems.id })
      .from(menuItems)
      .where(and(eq(menuItems.categoryId, categoryId), isNull(menuItems.deletedAt), inArray(menuItems.id, parsed.data.ids.length ? parsed.data.ids : [categoryId])));
    if (own.length !== parsed.data.ids.length) return { ok: false, error: "validation" };
    await db.transaction(async (tx) => {
      for (const [i, id] of parsed.data.ids.entries()) await tx.update(menuItems).set({ position: i }).where(eq(menuItems.id, id));
    });
    return { ok: true };
  });
}

export async function uploadItemPhoto(formData: FormData): Promise<MenuResult> {
  return withEdit(formData.get("restaurantId"), async ({ restaurant, plan, staff }, userId) => {
    if (!staff && !PLAN_FEATURES[plan].photos) return { ok: false, error: "plan_limit" };
    const itemId = String(formData.get("itemId") ?? "");
    const menu = await menuFor(restaurant.id);
    if (!z.uuid().safeParse(itemId).success || !(await itemInMenu(itemId, menu.id))) return { ok: false, error: "not_found" };
    if (formData.get("remove") === "on") {
      await db.update(menuItems).set({ photoUploadId: null }).where(eq(menuItems.id, itemId));
      return { ok: true };
    }
    const f = fileOf(formData, "photo");
    if (!f) return { ok: false, error: "empty" };
    const up = await saveUpload({ file: f, kind: "menu_photo", visibility: "public", ownerUserId: userId, allowed: IMAGE_TYPES, optimizeImage: { maxWidth: 800 } });
    await db.update(menuItems).set({ photoUploadId: up.id }).where(eq(menuItems.id, itemId));
    return { ok: true };
  });
}
