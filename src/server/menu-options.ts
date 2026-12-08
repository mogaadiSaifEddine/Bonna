import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { menuCategories, menuItemOptionGroups, menuItemOptions, menuItems } from "@/db/schema";
import { MENU_ALLERGENS, normalizeAllergens } from "@/lib/menu-allergens";
import { hasDefaultNames, normalizeGroup, OPTION_LIMITS, optionGroupsInput, type OptionGroupDef, type OptionGroupsParsed } from "@/lib/menu-options";

type Tx = Pick<typeof db, "select" | "insert" | "update" | "delete">;

/** Option groups (with options) of the given items, in menu order. */
export async function loadOptionGroups(itemIds: string[], tx: Pick<typeof db, "select"> = db): Promise<Map<string, OptionGroupDef[]>> {
  const out = new Map<string, OptionGroupDef[]>();
  if (itemIds.length === 0) return out;
  const groups = await tx
    .select()
    .from(menuItemOptionGroups)
    .where(inArray(menuItemOptionGroups.itemId, itemIds))
    .orderBy(asc(menuItemOptionGroups.position), asc(menuItemOptionGroups.createdAt));
  const options = groups.length
    ? await tx
        .select()
        .from(menuItemOptions)
        .where(inArray(menuItemOptions.groupId, groups.map((g) => g.id)))
        .orderBy(asc(menuItemOptions.position))
    : [];
  for (const g of groups) {
    const def: OptionGroupDef = {
      id: g.id,
      name: g.name,
      multiple: g.multiple,
      required: g.required,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      options: options
        .filter((o) => o.groupId === g.id)
        .map((o) => ({ id: o.id, name: o.name, priceDeltaMillimes: o.priceDeltaMillimes, available: o.available })),
    };
    out.set(g.itemId, [...(out.get(g.itemId) ?? []), def]);
  }
  return out;
}

/* ------------------------------ editor writes ------------------------------ */

const extrasSchema = z.object({
  optionGroups: optionGroupsInput.optional(),
  allergens: z.array(z.enum(MENU_ALLERGENS)).max(MENU_ALLERGENS.length).optional(),
  suggestedItemIds: z.array(z.uuid()).max(OPTION_LIMITS.maxSuggestions).optional(),
});
export type ItemExtras = { optionGroups?: OptionGroupsParsed; allergens?: string[]; suggestedItemIds?: string[] };

/**
 * Validates the item dialog's extras (options, allergens, suggestions). Suggested items must be
 * live items of the same menu (tenant scoping), never the item itself.
 */
export async function parseItemExtras(
  input: unknown,
  ctx: { menuId: string; defaultLanguage: string; itemId?: string },
): Promise<{ ok: true; extras: ItemExtras } | { ok: false; error: string }> {
  if (input == null) return { ok: true, extras: {} };
  const parsed = extrasSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
  const d = parsed.data;
  if (d.optionGroups && !hasDefaultNames(d.optionGroups, ctx.defaultLanguage)) return { ok: false, error: "option_name_required" };
  let suggestedItemIds = d.suggestedItemIds;
  if (suggestedItemIds) {
    suggestedItemIds = [...new Set(suggestedItemIds)].filter((id) => id !== ctx.itemId);
    if (suggestedItemIds.length) {
      const own = await db
        .select({ id: menuItems.id })
        .from(menuItems)
        .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
        .where(and(eq(menuCategories.menuId, ctx.menuId), inArray(menuItems.id, suggestedItemIds), isNull(menuItems.deletedAt)));
      if (own.length !== suggestedItemIds.length) return { ok: false, error: "not_found" };
    }
  }
  return {
    ok: true,
    extras: {
      optionGroups: d.optionGroups?.map(normalizeGroup),
      allergens: d.allergens ? normalizeAllergens(d.allergens) : undefined,
      suggestedItemIds,
    },
  };
}

/**
 * Writes extras inside the item's transaction. Option groups are upserted so ids stay stable
 * (carts already holding an option keep working); groups/options left out are deleted.
 * Ids that don't belong to this item are ignored and a new row is created instead.
 */
export async function writeItemExtras(tx: Tx, itemId: string, extras: ItemExtras): Promise<void> {
  const set: Partial<typeof menuItems.$inferInsert> = {};
  if (extras.allergens) set.allergens = extras.allergens;
  if (extras.suggestedItemIds) set.suggestedItemIds = extras.suggestedItemIds;
  if (Object.keys(set).length) await tx.update(menuItems).set(set).where(eq(menuItems.id, itemId));
  if (!extras.optionGroups) return;

  const existingGroups = await tx.select({ id: menuItemOptionGroups.id }).from(menuItemOptionGroups).where(eq(menuItemOptionGroups.itemId, itemId));
  const groupIds = new Set(existingGroups.map((g) => g.id));
  const existingOptions = groupIds.size
    ? await tx.select({ id: menuItemOptions.id, groupId: menuItemOptions.groupId }).from(menuItemOptions).where(inArray(menuItemOptions.groupId, [...groupIds]))
    : [];

  const keptGroups = new Set<string>();
  for (const [gi, g] of extras.optionGroups.entries()) {
    const values = { name: g.name, multiple: g.multiple, required: g.required, minSelect: g.minSelect, maxSelect: g.maxSelect, position: gi };
    let groupId: string;
    if (g.id && groupIds.has(g.id)) {
      groupId = g.id;
      await tx.update(menuItemOptionGroups).set(values).where(eq(menuItemOptionGroups.id, groupId));
    } else {
      const [row] = await tx.insert(menuItemOptionGroups).values({ ...values, itemId }).returning({ id: menuItemOptionGroups.id });
      groupId = row.id;
    }
    keptGroups.add(groupId);

    const mine = new Set(existingOptions.filter((o) => o.groupId === groupId).map((o) => o.id));
    const keptOptions: string[] = [];
    for (const [oi, o] of g.options.entries()) {
      const ov = { name: o.name, priceDeltaMillimes: o.priceDeltaMillimes, available: o.available, position: oi };
      if (o.id && mine.has(o.id)) {
        await tx.update(menuItemOptions).set(ov).where(eq(menuItemOptions.id, o.id));
        keptOptions.push(o.id);
      } else {
        const [row] = await tx.insert(menuItemOptions).values({ ...ov, groupId }).returning({ id: menuItemOptions.id });
        keptOptions.push(row.id);
      }
    }
    const dropOptions = [...mine].filter((id) => !keptOptions.includes(id));
    if (dropOptions.length) await tx.delete(menuItemOptions).where(inArray(menuItemOptions.id, dropOptions));
  }
  const dropGroups = [...groupIds].filter((id) => !keptGroups.has(id));
  if (dropGroups.length) await tx.delete(menuItemOptionGroups).where(inArray(menuItemOptionGroups.id, dropGroups));
}

