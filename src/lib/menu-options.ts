/**
 * Menu item options (size, extras, cooking…): pure rules shared by the editor, the diner
 * selection sheet and placeOrder. Prices are integer millimes; deltas are 0 or positive.
 */
import { z } from "zod";
import type { LocalizedText, MenuOrderItemOption } from "@/db/schema";
import { menuLocales } from "@/i18n/routing";
import { lt } from "@/lib/i18n-text";
import { cleanText } from "@/lib/validation";

export const OPTION_LIMITS = {
  maxGroups: 8,
  maxOptionsPerGroup: 20,
  /** 1 000 DT: an option never costs more than this. */
  maxDeltaMillimes: 1_000_000,
  maxSuggestions: 3,
} as const;

export type OptionDef = { id: string; name: LocalizedText; priceDeltaMillimes: number; available: boolean };
export type OptionGroupDef = {
  id: string;
  name: LocalizedText;
  multiple: boolean;
  required: boolean;
  minSelect: number;
  maxSelect: number | null;
  options: OptionDef[];
};

/** Minimal shape the selection rules need (DB groups and localized public groups both fit). */
export type BoundedGroup = {
  id: string;
  min: number;
  max: number;
  options: { id: string; available: boolean; priceDeltaMillimes: number }[];
};

/**
 * Effective selection bounds. Single choice: at most one. Multiple: up to maxSelect (or every option).
 * A required group needs at least max(1, minSelect); an optional one has no minimum.
 */
export function groupBounds(g: Pick<OptionGroupDef, "multiple" | "required" | "minSelect" | "maxSelect"> & { options: unknown[] }): { min: number; max: number } {
  const count = g.options.length;
  const max = g.multiple ? Math.max(1, Math.min(g.maxSelect ?? count, count)) : 1;
  const min = g.required ? Math.min(Math.max(1, g.minSelect), max) : 0;
  return { min, max };
}

export type DefGroup = { id: string; min: number; max: number; options: OptionDef[]; def: OptionGroupDef };
export const toBounded = (g: OptionGroupDef): DefGroup => ({ id: g.id, ...groupBounds(g), options: g.options, def: g });

export type SelectionError = "invalid_options" | "option_unavailable" | "options_required";
export type Selection<G extends BoundedGroup> =
  | { ok: true; chosen: { group: G; option: G["options"][number] }[]; deltaMillimes: number }
  | { ok: false; error: SelectionError; groupId?: string };

/**
 * Validates the chosen option ids against an item's groups: every id must belong to the item,
 * be available, appear once, and each group must respect its bounds. Chosen options come back
 * in menu order (group, then option) with the summed price delta.
 */
export function validateSelection<G extends BoundedGroup>(groups: G[], optionIds: readonly string[]): Selection<G> {
  if (new Set(optionIds).size !== optionIds.length) return { ok: false, error: "invalid_options" };
  const wanted = new Set(optionIds);
  const known = new Set(groups.flatMap((g) => g.options.map((o) => o.id)));
  for (const id of wanted) if (!known.has(id)) return { ok: false, error: "invalid_options" };

  const chosen: { group: G; option: G["options"][number] }[] = [];
  let deltaMillimes = 0;
  for (const g of groups) {
    const picked = g.options.filter((o) => wanted.has(o.id));
    if (picked.some((o) => !o.available)) return { ok: false, error: "option_unavailable", groupId: g.id };
    if (picked.length > g.max) return { ok: false, error: "invalid_options", groupId: g.id };
    if (picked.length < g.min) return { ok: false, error: "options_required", groupId: g.id };
    for (const o of picked) {
      chosen.push({ group: g, option: o });
      deltaMillimes += o.priceDeltaMillimes;
    }
  }
  return { ok: true, chosen, deltaMillimes };
}

/** False when a required group cannot be satisfied with the options still available. */
export function canBeOrdered(groups: BoundedGroup[]): boolean {
  return groups.every((g) => g.options.filter((o) => o.available).length >= g.min);
}

/** Lowest possible unit price: base + the cheapest available options each required group needs. */
export function fromPrice(base: number, groups: BoundedGroup[]): number {
  let total = base;
  for (const g of groups) {
    if (g.min === 0) continue;
    const deltas = g.options.filter((o) => o.available).map((o) => o.priceDeltaMillimes).sort((a, b) => a - b);
    total += deltas.slice(0, g.min).reduce((s, d) => s + d, 0);
  }
  return total;
}

/** True when some choice can make the item cost more than its lowest price (show "from"). */
export function hasVariablePrice(groups: BoundedGroup[]): boolean {
  return groups.some((g) => {
    const deltas = g.options.filter((o) => o.available).map((o) => o.priceDeltaMillimes);
    return deltas.length > 0 && (g.min === 0 ? deltas.some((d) => d > 0) : Math.max(...deltas) > Math.min(...deltas));
  });
}

/** Snapshot stored on the order item: names in the order locale (fallback fr → en → any). */
export function snapshotOptions(chosen: { group: { def: OptionGroupDef }; option: OptionDef }[], locale: string): MenuOrderItemOption[] {
  return chosen.map(({ group, option }) => ({
    group: lt(group.def.name, locale),
    name: lt(option.name, locale),
    priceDeltaMillimes: option.priceDeltaMillimes,
  }));
}

/** Cart identity: the same item with different options is a different line. */
export function cartLineKey(menuItemId: string, optionIds: readonly string[]): string {
  return optionIds.length ? `${menuItemId}|${[...optionIds].sort().join(",")}` : menuItemId;
}

/* ----------------------------- public (diner) shape ----------------------------- */

export type PublicOption = { id: string; name: string; priceDeltaMillimes: number; available: boolean };
export type PublicOptionGroup = { id: string; name: string; multiple: boolean; min: number; max: number; options: PublicOption[] };

/** Groups resolved to one language for the public page (smaller payload, no locale logic on the client). */
export function localizeGroups(groups: OptionGroupDef[], locale: string): PublicOptionGroup[] {
  return groups
    .filter((g) => g.options.length > 0)
    .map((g) => ({
      id: g.id,
      name: lt(g.name, locale),
      multiple: g.multiple,
      ...groupBounds(g),
      options: g.options.map((o) => ({ id: o.id, name: lt(o.name, locale), priceDeltaMillimes: o.priceDeltaMillimes, available: o.available })),
    }));
}

/* ------------------------------- editor input ------------------------------- */

const localizedName = z
  .partialRecord(z.enum(menuLocales), cleanText(80))
  .transform((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v)) as LocalizedText);

const optionInput = z.object({
  id: z.uuid().optional(),
  name: localizedName,
  priceDeltaMillimes: z.number().int().min(0).max(OPTION_LIMITS.maxDeltaMillimes),
  available: z.boolean().default(true),
});

const groupInput = z.object({
  id: z.uuid().optional(),
  name: localizedName,
  multiple: z.boolean(),
  required: z.boolean(),
  minSelect: z.number().int().min(0).max(OPTION_LIMITS.maxOptionsPerGroup).default(0),
  maxSelect: z.number().int().min(1).max(OPTION_LIMITS.maxOptionsPerGroup).nullable().default(null),
  options: z.array(optionInput).min(1).max(OPTION_LIMITS.maxOptionsPerGroup),
});

export const optionGroupsInput = z.array(groupInput).max(OPTION_LIMITS.maxGroups);
export type OptionGroupInput = z.input<typeof groupInput>;
export type OptionGroupsParsed = z.output<typeof optionGroupsInput>;

/** Stores consistent bounds: single choice → max 1; optional → min 0; min ≤ max ≤ option count. */
export function normalizeGroup<G extends { multiple: boolean; required: boolean; minSelect: number; maxSelect: number | null; options: unknown[] }>(g: G): G {
  const { min, max } = groupBounds(g);
  return {
    ...g,
    minSelect: min,
    maxSelect: g.multiple ? (g.maxSelect == null || g.maxSelect >= g.options.length ? null : max) : 1,
  };
}

/** Name in the default language is required for every group and option; returns false otherwise. */
export function hasDefaultNames(groups: OptionGroupsParsed, defaultLanguage: string): boolean {
  return groups.every((g) => !!g.name[defaultLanguage] && g.options.every((o) => !!o.name[defaultLanguage]));
}

/** "Taille : Grand · Suppléments : Fromage, Œuf" for order displays (staff board, tracking). */
export function optionsSummary(options: readonly MenuOrderItemOption[] | null | undefined): string {
  if (!options?.length) return "";
  const groups = new Map<string, string[]>();
  for (const o of options) groups.set(o.group, [...(groups.get(o.group) ?? []), o.name]);
  return [...groups].map(([g, names]) => (g ? `${g}: ${names.join(", ")}` : names.join(", "))).join(" · ");
}

/**
 * Server-side price of one order line's unit: the item price (already resolved for the time of day,
 * null when the item can't be sold) plus the deltas of the chosen options, with the options snapshot.
 */
export function priceWithOptions(
  basePrice: number | null,
  groups: OptionGroupDef[],
  optionIds: readonly string[],
  locale: string,
): { ok: true; unitMillimes: number; options: MenuOrderItemOption[] } | { ok: false; error: "item_unavailable" | SelectionError } {
  if (basePrice == null) return { ok: false, error: "item_unavailable" };
  const selection = validateSelection(groups.map(toBounded), optionIds);
  if (!selection.ok) return { ok: false, error: selection.error };
  return { ok: true, unitMillimes: basePrice + selection.deltaMillimes, options: snapshotOptions(selection.chosen, locale) };
}
