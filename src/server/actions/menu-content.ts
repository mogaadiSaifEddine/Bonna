"use server";

import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { menuGallery, menuSpecials, restaurants } from "@/db/schema";
import { menuLocales } from "@/i18n/routing";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { parseTND } from "@/lib/money";
import { IMAGE_TYPES, saveUpload, UploadError } from "@/lib/uploads";
import { cleanText } from "@/lib/validation";
import { restaurantEditAccess, revalidatePublicMenu, type EditAccess } from "@/server/menus";

export type ContentResult = { ok: true; id?: string } | { ok: false; error: string };

const MAX_GALLERY = 12;
const MAX_SPECIALS = 10;
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

async function withEdit(restaurantId: unknown, fn: (a: EditAccess, userId: string) => Promise<ContentResult>): Promise<ContentResult> {
  try {
    if (!z.uuid().safeParse(restaurantId).success) return { ok: false, error: "validation" };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    const access = await restaurantEditAccess(user, restaurantId as string);
    if (!access.staff && !PLAN_FEATURES[access.plan].structured) return { ok: false, error: "plan_limit" };
    const res = await fn(access, user.id);
    if (res.ok) {
      revalidatePublicMenu(access.restaurant.slug);
      revalidatePath("/[locale]/admin/restaurants", "layout");
      revalidatePath("/[locale]/compte", "layout");
    }
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    if (e instanceof UploadError) return { ok: false, error: e.code };
    throw e;
  }
}

const fileOf = (fd: FormData, key: string) => {
  const f = fd.get(key);
  return f instanceof File && f.size > 0 ? f : null;
};
const localized = (fd: FormData, prefix: string, max: number) =>
  Object.fromEntries(
    menuLocales.map((l) => [l, cleanText(max).parse(String(fd.get(`${prefix}.${l}`) ?? ""))]).filter(([, v]) => v !== ""),
  ) as Record<string, string>;
const upload = (file: File, userId: string, width: number) =>
  saveUpload({ file, kind: "restaurant_image", visibility: "public", ownerUserId: userId, allowed: IMAGE_TYPES, optimizeImage: { maxWidth: width } });

/* -------------------------------- about -------------------------------- */

export async function saveAbout(fd: FormData): Promise<ContentResult> {
  return withEdit(fd.get("restaurantId"), async ({ restaurant }, userId) => {
    const text = localized(fd, "text", 1500);
    const img = fileOf(fd, "image");
    const prev = restaurant.about?.imageUploadId ?? null;
    const imageUploadId = fd.get("removeImage") === "on" ? null : img ? (await upload(img, userId, 1200)).id : prev;
    await db
      .update(restaurants)
      .set({ about: Object.keys(text).length || imageUploadId ? { text, imageUploadId } : null })
      .where(eq(restaurants.id, restaurant.id));
    return { ok: true };
  });
}

/* ------------------------------- gallery ------------------------------- */

export async function addGalleryImages(fd: FormData): Promise<ContentResult> {
  return withEdit(fd.get("restaurantId"), async ({ restaurant }, userId) => {
    const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) return { ok: false, error: "empty" };
    const rows = await db.select({ id: menuGallery.id }).from(menuGallery).where(eq(menuGallery.restaurantId, restaurant.id));
    if (rows.length + files.length > MAX_GALLERY) return { ok: false, error: "gallery_full" };
    const [{ pos }] = await db.select({ pos: max(menuGallery.position) }).from(menuGallery).where(eq(menuGallery.restaurantId, restaurant.id));
    let p = (pos ?? -1) + 1;
    for (const f of files) {
      const up = await upload(f, userId, 1600);
      await db.insert(menuGallery).values({ restaurantId: restaurant.id, uploadId: up.id, position: p++ });
    }
    return { ok: true };
  });
}

export async function deleteGalleryImage(restaurantId: string, imageId: string): Promise<ContentResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(imageId).success) return { ok: false, error: "validation" };
    await db.delete(menuGallery).where(and(eq(menuGallery.id, imageId), eq(menuGallery.restaurantId, restaurant.id)));
    return { ok: true };
  });
}

/** Persist a new order (ids of this restaurant's images, in display order). */
export async function reorderGallery(restaurantId: string, ids: string[]): Promise<ContentResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    if (!z.array(z.uuid()).max(MAX_GALLERY).safeParse(ids).success) return { ok: false, error: "validation" };
    await db.transaction(async (tx) => {
      for (const [i, id] of ids.entries()) {
        await tx.update(menuGallery).set({ position: i }).where(and(eq(menuGallery.id, id), eq(menuGallery.restaurantId, restaurant.id)));
      }
    });
    return { ok: true };
  });
}

/* ------------------------------- specials ------------------------------ */

const specialSchema = z.object({
  name: z.record(z.string(), z.string()).refine((n) => Object.keys(n).length > 0),
  description: z.record(z.string(), z.string()),
  days: z.array(z.enum(DAYS)),
  active: z.boolean(),
});

export async function saveSpecial(fd: FormData): Promise<ContentResult> {
  return withEdit(fd.get("restaurantId"), async ({ restaurant }, userId) => {
    const parsed = specialSchema.safeParse({
      name: localized(fd, "name", 120),
      description: localized(fd, "description", 400),
      days: fd.getAll("days").map(String),
      active: fd.get("active") === "on",
    });
    if (!parsed.success) return { ok: false, error: "name_required" };
    let price: number | null = null;
    const rawPrice = String(fd.get("price") ?? "").trim();
    if (rawPrice) {
      try {
        price = parseTND(rawPrice);
      } catch {
        return { ok: false, error: "price" };
      }
      if (price < 0) return { ok: false, error: "price" };
    }
    const id = String(fd.get("id") ?? "");
    const existing = id && z.uuid().safeParse(id).success
      ? (await db.select().from(menuSpecials).where(and(eq(menuSpecials.id, id), eq(menuSpecials.restaurantId, restaurant.id))).limit(1))[0]
      : undefined;
    if (id && !existing) return { ok: false, error: "not_found" };
    const photo = fileOf(fd, "photo");
    const photoUploadId = fd.get("removePhoto") === "on" ? null : photo ? (await upload(photo, userId, 800)).id : (existing?.photoUploadId ?? null);
    const values = { name: parsed.data.name, description: parsed.data.description, priceMillimes: price, photoUploadId, days: parsed.data.days, active: parsed.data.active };
    if (existing) {
      await db.update(menuSpecials).set(values).where(eq(menuSpecials.id, existing.id));
      return { ok: true, id: existing.id };
    }
    const rows = await db.select({ id: menuSpecials.id }).from(menuSpecials).where(eq(menuSpecials.restaurantId, restaurant.id));
    if (rows.length >= MAX_SPECIALS) return { ok: false, error: "specials_full" };
    const [{ pos }] = await db.select({ pos: max(menuSpecials.position) }).from(menuSpecials).where(eq(menuSpecials.restaurantId, restaurant.id));
    const [row] = await db.insert(menuSpecials).values({ ...values, restaurantId: restaurant.id, position: (pos ?? -1) + 1 }).returning({ id: menuSpecials.id });
    return { ok: true, id: row.id };
  });
}

export async function setSpecialActive(restaurantId: string, id: string, active: boolean): Promise<ContentResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(id).success) return { ok: false, error: "validation" };
    await db.update(menuSpecials).set({ active: !!active }).where(and(eq(menuSpecials.id, id), eq(menuSpecials.restaurantId, restaurant.id)));
    return { ok: true };
  });
}

export async function deleteSpecial(restaurantId: string, id: string): Promise<ContentResult> {
  return withEdit(restaurantId, async ({ restaurant }) => {
    if (!z.uuid().safeParse(id).success) return { ok: false, error: "validation" };
    await db.delete(menuSpecials).where(and(eq(menuSpecials.id, id), eq(menuSpecials.restaurantId, restaurant.id)));
    return { ok: true };
  });
}
