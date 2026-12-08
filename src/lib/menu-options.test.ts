import { describe, expect, it } from "vitest";
import { normalizeAllergens } from "@/lib/menu-allergens";
import {
  canBeOrdered,
  cartLineKey,
  fromPrice,
  groupBounds,
  hasDefaultNames,
  hasVariablePrice,
  localizeGroups,
  normalizeGroup,
  optionGroupsInput,
  optionsSummary,
  priceWithOptions,
  toBounded,
  validateSelection,
  type OptionGroupDef,
} from "@/lib/menu-options";
import { promptCandidates, suggestionsFor } from "@/lib/menu-suggestions";
import { resolveItemPrice } from "@/lib/order-rules";

const size: OptionGroupDef = {
  id: "g-size",
  name: { fr: "Taille", en: "Size", ar: "الحجم" },
  multiple: false,
  required: true,
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: "o-small", name: { fr: "Petit", en: "Small" }, priceDeltaMillimes: 0, available: true },
    { id: "o-large", name: { fr: "Grand", en: "Large" }, priceDeltaMillimes: 1500, available: true },
  ],
};
const extras: OptionGroupDef = {
  id: "g-extras",
  name: { fr: "Suppléments", en: "Extras" },
  multiple: true,
  required: false,
  minSelect: 0,
  maxSelect: 2,
  options: [
    { id: "o-cheese", name: { fr: "Fromage" }, priceDeltaMillimes: 1000, available: true },
    { id: "o-egg", name: { fr: "Œuf" }, priceDeltaMillimes: 800, available: true },
    { id: "o-ham", name: { fr: "Jambon" }, priceDeltaMillimes: 1200, available: false },
  ],
};
const groups = [size, extras];

describe("groupBounds", () => {
  it("single choice is at most one; required needs at least one", () => {
    expect(groupBounds(size)).toEqual({ min: 1, max: 1 });
    expect(groupBounds({ ...size, required: false })).toEqual({ min: 0, max: 1 });
  });
  it("multiple choice: max defaults to option count, min only when required, clamped", () => {
    expect(groupBounds(extras)).toEqual({ min: 0, max: 2 });
    expect(groupBounds({ ...extras, maxSelect: null })).toEqual({ min: 0, max: 3 });
    expect(groupBounds({ ...extras, required: true, minSelect: 0 })).toEqual({ min: 1, max: 2 });
    expect(groupBounds({ ...extras, required: true, minSelect: 5 })).toEqual({ min: 2, max: 2 });
    expect(groupBounds({ ...extras, maxSelect: 99 })).toEqual({ min: 0, max: 3 });
  });
});

describe("validateSelection", () => {
  const bounded = groups.map(toBounded);
  it("accepts a valid choice and sums the deltas in menu order", () => {
    const r = validateSelection(bounded, ["o-egg", "o-large", "o-cheese"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.deltaMillimes).toBe(1500 + 1000 + 800);
    expect(r.chosen.map((c) => c.option.id)).toEqual(["o-large", "o-cheese", "o-egg"]);
  });
  it("requires required groups", () => {
    expect(validateSelection(bounded, [])).toEqual({ ok: false, error: "options_required", groupId: "g-size" });
    expect(validateSelection(bounded, ["o-cheese"])).toMatchObject({ ok: false, error: "options_required" });
  });
  it("rejects too many choices in a group", () => {
    expect(validateSelection(bounded, ["o-small", "o-large"])).toMatchObject({ ok: false, error: "invalid_options", groupId: "g-size" });
  });
  it("rejects options of another item, unknown ids and duplicates", () => {
    expect(validateSelection(bounded, ["o-small", "o-from-other-item"])).toMatchObject({ ok: false, error: "invalid_options" });
    expect(validateSelection(bounded, ["o-small", "o-small"])).toMatchObject({ ok: false, error: "invalid_options" });
  });
  it("rejects unavailable options", () => {
    expect(validateSelection(bounded, ["o-small", "o-ham"])).toMatchObject({ ok: false, error: "option_unavailable", groupId: "g-extras" });
  });
  it("items without options accept only an empty selection", () => {
    expect(validateSelection([], [])).toEqual({ ok: true, chosen: [], deltaMillimes: 0 });
    expect(validateSelection([], ["o-small"])).toMatchObject({ ok: false });
  });
});

describe("priceWithOptions (placeOrder pricing core)", () => {
  it("adds option deltas to the time-of-day item price and snapshots names in the order locale", () => {
    const windows = { lunch: { start: "12:00", end: "15:00" }, dinner: { start: "19:00", end: "23:00" } };
    const base = resolveItemPrice({ regular: 8000, lunch: 7000, dinner: 9000 }, windows, { timePrices: true, nowMin: 13 * 60 });
    const r = priceWithOptions(base, groups, ["o-large", "o-cheese"], "en");
    expect(r).toEqual({
      ok: true,
      unitMillimes: 7000 + 1500 + 1000,
      options: [
        { group: "Size", name: "Large", priceDeltaMillimes: 1500 },
        { group: "Extras", name: "Fromage", priceDeltaMillimes: 1000 }, // falls back to fr
      ],
    });
  });
  it("is unavailable without an item price, and reports invalid options", () => {
    expect(priceWithOptions(null, groups, ["o-small"], "fr")).toEqual({ ok: false, error: "item_unavailable" });
    expect(priceWithOptions(5000, groups, [], "fr")).toEqual({ ok: false, error: "options_required" });
  });
  it("plain items cost their price", () => {
    expect(priceWithOptions(5000, [], [], "fr")).toEqual({ ok: true, unitMillimes: 5000, options: [] });
  });
});

describe("display helpers", () => {
  it("fromPrice adds the cheapest choices of required groups only", () => {
    expect(fromPrice(5000, groups.map(toBounded))).toBe(5000);
    const pricey = { ...size, options: [{ ...size.options[0], priceDeltaMillimes: 500 }, size.options[1]] };
    expect(fromPrice(5000, [toBounded(pricey)])).toBe(5500);
  });
  it("hasVariablePrice is true when a choice can raise the price", () => {
    expect(hasVariablePrice(groups.map(toBounded))).toBe(true);
    const flat = { ...size, options: size.options.map((o) => ({ ...o, priceDeltaMillimes: 0 })) };
    expect(hasVariablePrice([toBounded(flat)])).toBe(false);
    expect(hasVariablePrice([])).toBe(false);
  });
  it("canBeOrdered is false when a required group has nothing left", () => {
    expect(canBeOrdered(groups.map(toBounded))).toBe(true);
    const soldOut = { ...size, options: size.options.map((o) => ({ ...o, available: false })) };
    expect(canBeOrdered([toBounded(soldOut)])).toBe(false);
  });
  it("cart line key separates option combinations, independent of order", () => {
    expect(cartLineKey("i1", [])).toBe("i1");
    expect(cartLineKey("i1", ["b", "a"])).toBe(cartLineKey("i1", ["a", "b"]));
    expect(cartLineKey("i1", ["a"])).not.toBe(cartLineKey("i1", ["b"]));
  });
  it("optionsSummary groups names by group", () => {
    expect(optionsSummary([
      { group: "Taille", name: "Grand", priceDeltaMillimes: 1500 },
      { group: "Suppléments", name: "Fromage", priceDeltaMillimes: 1000 },
      { group: "Suppléments", name: "Œuf", priceDeltaMillimes: 800 },
    ])).toBe("Taille: Grand · Suppléments: Fromage, Œuf");
    expect(optionsSummary([])).toBe("");
    expect(optionsSummary(undefined)).toBe("");
  });
  it("localizeGroups resolves names and drops empty groups", () => {
    const out = localizeGroups([size, { ...extras, options: [] }], "ar");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ name: "الحجم", min: 1, max: 1, options: [{ name: "Petit" }, { name: "Grand" }] });
  });
});

describe("editor input", () => {
  it("parses, trims names and normalizes bounds", () => {
    const parsed = optionGroupsInput.parse([
      { name: { fr: " Taille ", en: "" }, multiple: false, required: true, minSelect: 3, maxSelect: 4, options: [{ name: { fr: "Petit" }, priceDeltaMillimes: 0 }, { name: { fr: "Grand" }, priceDeltaMillimes: 1500 }] },
    ]);
    expect(parsed[0].name).toEqual({ fr: "Taille" });
    expect(normalizeGroup(parsed[0])).toMatchObject({ minSelect: 1, maxSelect: 1 });
    expect(normalizeGroup({ ...parsed[0], multiple: true, required: false, minSelect: 2, maxSelect: 9 })).toMatchObject({ minSelect: 0, maxSelect: null });
    expect(hasDefaultNames(parsed, "fr")).toBe(true);
    expect(hasDefaultNames(parsed, "ar")).toBe(false);
  });
  it("rejects negative deltas, empty groups and unknown locales", () => {
    const opt = { name: { fr: "x" }, priceDeltaMillimes: 0 };
    expect(optionGroupsInput.safeParse([{ name: { fr: "g" }, multiple: false, required: false, options: [{ ...opt, priceDeltaMillimes: -1 }] }]).success).toBe(false);
    expect(optionGroupsInput.safeParse([{ name: { fr: "g" }, multiple: false, required: false, options: [] }]).success).toBe(false);
    expect(optionGroupsInput.safeParse([{ name: { xx: "g" }, multiple: false, required: false, options: [opt] }]).success).toBe(false);
  });
});

describe("allergens", () => {
  it("keeps known allergens once, in the regulation order", () => {
    expect(normalizeAllergens(["milk", "gluten", "milk", "unicorn"])).toEqual(["gluten", "milk"]);
  });
});

describe("suggested add-ons", () => {
  const orderable = new Set(["coffee", "tea", "juice", "cake"]);
  const defaultItems = [
    { id: "coffee", categoryId: "drinks" },
    { id: "tea", categoryId: "drinks" },
    { id: "soldout", categoryId: "drinks" },
  ];
  it("uses the item's own list first, filtered to orderable items and capped", () => {
    expect(suggestionsFor({ id: "cake", categoryId: "pastry", suggestedItemIds: ["juice", "soldout", "cake", "coffee"] }, { orderable, defaultItems })).toEqual(["juice", "coffee"]);
    expect(suggestionsFor({ id: "x", categoryId: "pastry", suggestedItemIds: ["juice", "coffee", "tea", "cake"] }, { orderable, defaultItems })).toHaveLength(3);
  });
  it("falls back to default-suggestion categories, never the item's own category", () => {
    expect(suggestionsFor({ id: "cake", categoryId: "pastry", suggestedItemIds: [] }, { orderable, defaultItems })).toEqual(["coffee", "tea"]);
    expect(suggestionsFor({ id: "coffee", categoryId: "drinks", suggestedItemIds: [] }, { orderable, defaultItems })).toEqual([]);
  });
  it("prompts at most once per item per session and skips what is already in the cart", () => {
    const map = { cake: ["coffee", "tea"] };
    expect(promptCandidates("cake", map, new Set(["coffee"]), new Set())).toEqual(["tea"]);
    expect(promptCandidates("cake", map, new Set(), new Set(["cake"]))).toEqual([]);
    expect(promptCandidates("bread", map, new Set(), new Set())).toEqual([]);
  });
});
