"use server";

import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { deliveryZones, packItems, packs, priceTiers, productOptions, products } from "@/db/schema";
import { assertRole, AuthError } from "@/lib/auth/session";
import { MENU_PLANS } from "@/lib/menu-plans";
import { formatTND } from "@/lib/money";
import { defaultSelection, PricingError, validatePackPrice } from "@/lib/pricing";
import { slugify } from "@/lib/slug";
import { IMAGE_TYPES, saveUpload, UploadError } from "@/lib/uploads";
import { cleanText } from "@/lib/validation";
import { getPacksByIds, getProductsByIds, quoteProduct, type FullProduct } from "@/server/catalogue";
import { audit } from "@/server/audit";
import { setSetting } from "@/server/settings";

export type CatalogueResult = { ok: true; id?: string } | { ok: false; error: string };

async function admin(action: string, fn: (userId: string) => Promise<CatalogueResult>): Promise<CatalogueResult> {
  try {
    const user = await assertRole(["admin"]);
    const res = await fn(user.id);
    if (res.ok) {
      await audit(user.id, action, res.id);
      // Storefront pages are statically generated: refresh them.
      revalidatePath("/[locale]", "layout");
    }
    return res;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    if (e instanceof UploadError) return { ok: false, error: e.code };
    throw e;
  }
}

const fail = (e: z.ZodError) => ({ ok: false as const, error: `validation:${e.issues[0]?.path.join(".")}` });
const money = z.number().int().min(0).max(1_000_000_000);
const i18n = (max: number, required: boolean) =>
  z.object({
    fr: required ? cleanText(max).pipe(z.string().min(1)) : cleanText(max).optional().default(""),
    ar: cleanText(max).optional().default(""),
    en: cleanText(max).optional().default(""),
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Record<string, string>);
const slug = z.string().transform((s) => slugify(s)).pipe(z.string().min(3).max(48));
const specs = z.object({
  widthMm: z.number().positive().max(2000).optional(),
  heightMm: z.number().positive().max(2000).optional(),
  bleedMm: z.number().min(0).max(20).optional(),
  pages: z.number().int().min(1).max(500).optional(),
  material: cleanText(120).optional(),
});

/* -------------------------------- products ------------------------------- */

const productSchema = z.object({
  id: z.uuid().optional(),
  slug,
  category: z.enum(["menu", "business_card", "qr_stand", "nfc_stand", "sticker", "flyer", "digital_menu", "other"]),
  name: i18n(120, true),
  description: i18n(2000, false),
  specs,
  requiresDesign: z.boolean(),
  allowOwnFile: z.boolean(),
  freeRevisions: z.number().int().min(0).max(10),
  designFeeMillimes: money,
  minQuantity: z.number().int().min(1).max(100_000),
  active: z.boolean(),
  position: z.number().int().min(0).max(10_000),
  tiers: z
    .array(z.object({ minQuantity: z.number().int().min(1), unitPriceMillimes: money.pipe(z.number().min(1)) }))
    .min(1)
    .refine((ts) => new Set(ts.map((t) => t.minQuantity)).size === ts.length, { message: "duplicate_tier" }),
  options: z
    .array(
      z.object({
        group: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{0,29}$/),
        code: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/),
        label: i18n(120, true),
        priceMode: z.enum(["add_per_unit", "add_flat", "multiplier"]),
        value: z.number().int().min(0).max(100_000_000),
        isDefault: z.boolean(),
        specs: specs.optional(),
      }),
    )
    .max(100)
    .refine((os) => new Set(os.map((o) => `${o.group}:${o.code}`)).size === os.length, { message: "duplicate_option" }),
});

export type ProductInput = z.input<typeof productSchema>;

export async function saveProduct(input: unknown): Promise<CatalogueResult> {
  return admin("saveProduct", async () => {
    const parsed = productSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error);
    const d = parsed.data;

    // Exactly one default per option group.
    const groups = [...new Set(d.options.map((o) => o.group))];
    for (const g of groups) {
      const inGroup = d.options.filter((o) => o.group === g);
      const keep = Math.max(0, inGroup.findIndex((o) => o.isDefault)); // first marked default, else the first option
      inGroup.forEach((o, i) => (o.isDefault = i === keep));
      if (inGroup.some((o) => o.priceMode === "multiplier" && o.value === 0)) return { ok: false, error: "validation:multiplier" };
    }

    const [clash] = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, d.slug), d.id ? ne(products.id, d.id) : undefined))
      .limit(1);
    if (clash) return { ok: false, error: "slug_taken" };

    // Sanity check: the default configuration must be priceable at the minimum quantity.
    const probe = { ...d, options: d.options.map((o, i) => ({ ...o, id: String(i), productId: "", position: i, specs: o.specs ?? null })) } as unknown as FullProduct;
    try {
      const minQty = Math.max(d.minQuantity, Math.min(...d.tiers.map((t) => t.minQuantity)));
      quoteProduct(probe, defaultSelection(probe.options), minQty, d.requiresDesign ? "we_design" : null);
    } catch (e) {
      if (e instanceof PricingError) return { ok: false, error: `pricing:${e.message}` };
      throw e;
    }

    const values = {
      slug: d.slug, category: d.category, name: d.name, description: Object.keys(d.description).length ? d.description : null,
      specs: d.specs, requiresDesign: d.requiresDesign, allowOwnFile: d.allowOwnFile, freeRevisions: d.freeRevisions,
      designFeeMillimes: d.designFeeMillimes, minQuantity: d.minQuantity, active: d.active, position: d.position,
    };
    const id = await db.transaction(async (tx) => {
      let pid = d.id;
      if (pid) {
        const [row] = await tx.update(products).set(values).where(and(eq(products.id, pid), isNull(products.deletedAt))).returning({ id: products.id });
        if (!row) throw new Error("not_found");
      } else {
        pid = (await tx.insert(products).values(values).returning({ id: products.id }))[0].id;
      }
      await tx.delete(priceTiers).where(eq(priceTiers.productId, pid));
      await tx.insert(priceTiers).values(d.tiers.map((t) => ({ productId: pid!, ...t })));
      // Options are keyed by (group, code): pack items and order snapshots refer to codes, not ids.
      await tx.delete(productOptions).where(eq(productOptions.productId, pid));
      if (d.options.length) {
        await tx.insert(productOptions).values(d.options.map((o, i) => ({ productId: pid!, ...o, specs: o.specs ?? null, position: i })));
      }
      return pid;
    });
    return { ok: true, id };
  });
}

export async function uploadProductImage(formData: FormData): Promise<CatalogueResult> {
  return admin("uploadProductImage", async (userId) => {
    const id = String(formData.get("productId") ?? "");
    const target = formData.get("target") === "pack" ? "pack" : "product";
    if (!z.uuid().safeParse(id).success) return { ok: false, error: "validation" };
    const file = formData.get("image");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "empty" };
    const up = await saveUpload({ file, kind: "product_image", visibility: "public", ownerUserId: userId, allowed: IMAGE_TYPES, optimizeImage: { maxWidth: 1200 } });
    if (target === "pack") await db.update(packs).set({ imageUploadId: up.id }).where(eq(packs.id, id));
    else await db.update(products).set({ imageUploadId: up.id }).where(eq(products.id, id));
    return { ok: true, id };
  });
}

export async function deleteProduct(id: string): Promise<CatalogueResult> {
  return admin("deleteProduct", async () => {
    if (!z.uuid().safeParse(id).success) return { ok: false, error: "validation" };
    const used = await db
      .select({ id: packs.id })
      .from(packItems)
      .innerJoin(packs, eq(packs.id, packItems.packId))
      .where(and(eq(packItems.productId, id), isNull(packs.deletedAt)))
      .limit(1);
    if (used.length) return { ok: false, error: "in_pack" };
    await db.update(products).set({ deletedAt: new Date(), active: false }).where(eq(products.id, id));
    return { ok: true, id };
  });
}

/* ---------------------------------- packs --------------------------------- */

const packSchema = z.object({
  id: z.uuid().optional(),
  slug,
  name: i18n(120, true),
  description: i18n(2000, false),
  priceMillimes: money.pipe(z.number().min(1)),
  menuPlan: z.enum(MENU_PLANS).nullable(),
  menuMonths: z.number().int().min(1).max(36).nullable(),
  active: z.boolean(),
  position: z.number().int().min(0).max(10_000),
  items: z
    .array(z.object({ productId: z.uuid(), quantity: z.number().int().min(1).max(100_000), options: z.record(z.string(), z.string()) }))
    .min(1)
    .max(30),
});

export type PackInput = z.input<typeof packSchema>;

export async function savePack(input: unknown): Promise<CatalogueResult> {
  return admin("savePack", async (userId) => {
    const parsed = packSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error);
    const d = parsed.data;
    if (!!d.menuPlan !== !!d.menuMonths) return { ok: false, error: "validation:menuMonths" };

    const [clash] = await db
      .select({ id: packs.id })
      .from(packs)
      .where(and(eq(packs.slug, d.slug), d.id ? ne(packs.id, d.id) : undefined))
      .limit(1);
    if (clash) return { ok: false, error: "slug_taken" };

    const prods = await getProductsByIds([...new Set(d.items.map((i) => i.productId))]);
    for (const [i, it] of d.items.entries()) {
      const p = prods.find((x) => x.id === it.productId);
      if (!p) return { ok: false, error: `validation:items.${i}.productId` };
      try {
        quoteProduct(p, { ...defaultSelection(p.options), ...it.options }, it.quantity, "we_design");
      } catch (e) {
        if (e instanceof PricingError) return { ok: false, error: `pricing:${e.message} (${it.quantity} × ${p.slug})` };
        throw e;
      }
    }

    const values = {
      slug: d.slug, name: d.name, description: Object.keys(d.description).length ? d.description : null, priceMillimes: d.priceMillimes,
      menuPlan: d.menuPlan, menuMonths: d.menuMonths, active: d.active, position: d.position,
    };
    const id = await db.transaction(async (tx) => {
      let pid = d.id;
      if (pid) await tx.update(packs).set(values).where(eq(packs.id, pid));
      else pid = (await tx.insert(packs).values(values).returning({ id: packs.id }))[0].id;
      await tx.delete(packItems).where(eq(packItems.packId, pid));
      await tx.insert(packItems).values(d.items.map((it, i) => ({ packId: pid!, ...it, position: i })));
      return pid;
    });

    // A pack must be cheaper than buying its components separately.
    const [full] = await getPacksByIds([id]);
    const check = validatePackPrice(d.priceMillimes, full.componentsValueMillimes);
    if (!check.ok && d.active) {
      await db.update(packs).set({ active: false }).where(eq(packs.id, id));
      await audit(userId, "savePack", id); // saved, but forced inactive
      return { ok: false, error: `pack_price:${formatTND(full.componentsValueMillimes)}` };
    }
    return { ok: true, id };
  });
}

export async function deletePack(id: string): Promise<CatalogueResult> {
  return admin("deletePack", async () => {
    if (!z.uuid().safeParse(id).success) return { ok: false, error: "validation" };
    await db.update(packs).set({ deletedAt: new Date(), active: false }).where(eq(packs.id, id));
    return { ok: true, id };
  });
}

/* ------------------------------ delivery zones ----------------------------- */

export async function saveDeliveryZones(input: unknown): Promise<CatalogueResult> {
  return admin("saveDeliveryZones", async () => {
    const parsed = z.array(z.object({ code: z.string().max(40), feeMillimes: money, active: z.boolean() })).max(50).safeParse(input);
    if (!parsed.success) return fail(parsed.error);
    const codes = parsed.data.map((z) => z.code);
    const existing = await db.select({ code: deliveryZones.code }).from(deliveryZones).where(inArray(deliveryZones.code, codes));
    if (existing.length !== codes.length) return { ok: false, error: "validation" };
    await db.transaction(async (tx) => {
      for (const zr of parsed.data) await tx.update(deliveryZones).set({ feeMillimes: zr.feeMillimes, active: zr.active }).where(eq(deliveryZones.code, zr.code));
    });
    return { ok: true };
  });
}

/* --------------------------------- settings -------------------------------- */

const planPrice = z.object({ monthly: money, yearly: money });
const settingsSchema = z.object({
  deposit_percent: z.number().int().min(0).max(100),
  extra_revision_fee_millimes: money,
  bank_transfer: z.object({ bankName: cleanText(120).pipe(z.string().min(1)), holder: cleanText(120).pipe(z.string().min(1)), rib: z.string().trim().regex(/^[0-9 ]{20,30}$/) }),
  d17_phone: z.string().trim().regex(/^\d{8}$/),
  whatsapp_number: z.string().trim().regex(/^216\d{8}$/),
  menu_plans: z.object({ basic: planPrice, standard: planPrice, premium: planPrice }),
});

export type SettingsInput = z.input<typeof settingsSchema>;

export async function saveSettings(input: unknown): Promise<CatalogueResult> {
  return admin("saveSettings", async () => {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error);
    for (const [k, v] of Object.entries(parsed.data)) await setSetting(k as keyof typeof parsed.data, v as never);
    return { ok: true };
  });
}
