import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { packItems, packs, priceTiers, productOptions, products } from "@/db/schema";
import { priceLine, type LineQuote } from "@/lib/pricing";
import { getSetting } from "./settings";

export type ProductRow = typeof products.$inferSelect;
export type ProductOptionRow = typeof productOptions.$inferSelect;
export type FullProduct = ProductRow & {
  options: ProductOptionRow[];
  tiers: { minQuantity: number; unitPriceMillimes: number }[];
};

export async function listProducts(opts: { includeInactive?: boolean } = {}) {
  const rows = await db
    .select()
    .from(products)
    .where(
      opts.includeInactive
        ? isNull(products.deletedAt)
        : and(isNull(products.deletedAt), eq(products.active, true)),
    )
    .orderBy(asc(products.position), asc(products.createdAt));
  return attach(rows);
}

export async function getProductBySlug(slug: string, opts: { includeInactive?: boolean } = {}) {
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), isNull(products.deletedAt), opts.includeInactive ? undefined : eq(products.active, true)))
    .limit(1);
  return (await attach(rows))[0] ?? null;
}

export async function getProductsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(products)
    .where(and(inArray(products.id, ids), isNull(products.deletedAt)));
  return attach(rows);
}

async function attach(rows: ProductRow[]): Promise<FullProduct[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [opts, tiers] = await Promise.all([
    db.select().from(productOptions).where(inArray(productOptions.productId, ids)).orderBy(asc(productOptions.position)),
    db.select().from(priceTiers).where(inArray(priceTiers.productId, ids)).orderBy(asc(priceTiers.minQuantity)),
  ]);
  return rows.map((r) => ({
    ...r,
    options: opts.filter((o) => o.productId === r.id),
    tiers: tiers
      .filter((t) => t.productId === r.id)
      .map((t) => ({ minQuantity: t.minQuantity, unitPriceMillimes: t.unitPriceMillimes })),
  }));
}

/** Lowest unit price ("à partir de") for catalogue cards. */
export function fromPrice(p: FullProduct): number | null {
  if (p.tiers.length === 0) return null;
  return Math.min(...p.tiers.map((t) => t.unitPriceMillimes));
}

export function quoteProduct(
  p: FullProduct,
  selection: Record<string, string>,
  quantity: number,
  designMode: "we_design" | "own_file" | null,
): LineQuote {
  return priceLine({
    tiers: p.tiers,
    options: p.options,
    selection,
    quantity,
    productMinQuantity: p.minQuantity,
    designMode: p.requiresDesign ? designMode : null,
    designFeeMillimes: p.designFeeMillimes,
  });
}

/* --------------------------------- packs -------------------------------- */

export type PackRow = typeof packs.$inferSelect;
export type FullPack = PackRow & {
  items: { id: string; quantity: number; options: Record<string, string>; position: number; product: FullProduct }[];
  componentsValueMillimes: number;
};

export async function listPacks(opts: { includeInactive?: boolean } = {}) {
  const rows = await db
    .select()
    .from(packs)
    .where(opts.includeInactive ? isNull(packs.deletedAt) : and(isNull(packs.deletedAt), eq(packs.active, true)))
    .orderBy(asc(packs.position));
  return attachPacks(rows);
}

export async function getPackBySlug(slug: string, opts: { includeInactive?: boolean } = {}) {
  const rows = await db
    .select()
    .from(packs)
    .where(and(eq(packs.slug, slug), isNull(packs.deletedAt), opts.includeInactive ? undefined : eq(packs.active, true)))
    .limit(1);
  return (await attachPacks(rows))[0] ?? null;
}

export async function getPacksByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db.select().from(packs).where(and(inArray(packs.id, ids), isNull(packs.deletedAt)));
  return attachPacks(rows);
}

async function attachPacks(rows: PackRow[]): Promise<FullPack[]> {
  if (rows.length === 0) return [];
  const items = await db
    .select()
    .from(packItems)
    .where(inArray(packItems.packId, rows.map((r) => r.id)))
    .orderBy(asc(packItems.position));
  const prods = await getProductsByIds([...new Set(items.map((i) => i.productId))]);
  const plans = await getSetting("menu_plans");
  return rows.map((pack) => {
    const its = items
      .filter((i) => i.packId === pack.id)
      .flatMap((i) => {
        const product = prods.find((p) => p.id === i.productId);
        return product ? [{ id: i.id, quantity: i.quantity, options: i.options, position: i.position, product }] : [];
      });
    let value = 0;
    for (const it of its) {
      try {
        value += quoteProduct(it.product, it.options, it.quantity, "we_design").lineTotalMillimes;
      } catch {
        /* invalid component: ignored in value, flagged in admin */
      }
    }
    if (pack.menuPlan && pack.menuMonths) {
      const plan = plans[pack.menuPlan];
      value += pack.menuMonths >= 12
        ? Math.round((plan.yearly * pack.menuMonths) / 12)
        : plan.monthly * pack.menuMonths;
    }
    return { ...pack, items: its, componentsValueMillimes: value };
  });
}
