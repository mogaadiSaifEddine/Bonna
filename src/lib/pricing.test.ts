import { describe, expect, it } from "vitest";
import {
  computeOrderTotals,
  defaultSelection,
  depositFor,
  minimumQuantity,
  packComponentsValue,
  priceLine,
  PricingError,
  revisionFee,
  tierFor,
  validatePackPrice,
  type PricedOption,
  type PriceTier,
} from "./pricing";

const menuTiers: PriceTier[] = [
  { minQuantity: 10, unitPriceMillimes: 10000 },
  { minQuantity: 1, unitPriceMillimes: 15000 },
  { minQuantity: 25, unitPriceMillimes: 8500 },
  { minQuantity: 5, unitPriceMillimes: 12000 },
];
const menuOptions: PricedOption[] = [
  { group: "size", code: "a4", priceMode: "add_per_unit", value: 0, isDefault: true },
  { group: "size", code: "a3", priceMode: "add_per_unit", value: 6000 },
  { group: "finish", code: "matte", priceMode: "add_per_unit", value: 0, isDefault: true },
  { group: "finish", code: "laminated", priceMode: "add_per_unit", value: 2500 },
  { group: "setup", code: "none", priceMode: "add_flat", value: 0, isDefault: true },
  { group: "setup", code: "rush", priceMode: "add_flat", value: 20000 },
];
const cardTiers: PriceTier[] = [
  { minQuantity: 100, unitPriceMillimes: 250 },
  { minQuantity: 500, unitPriceMillimes: 120 },
];
const cardOptions: PricedOption[] = [
  { group: "sides", code: "recto", priceMode: "multiplier", value: 1000, isDefault: true },
  { group: "sides", code: "recto_verso", priceMode: "multiplier", value: 1300 },
  { group: "finish", code: "soft_touch", priceMode: "add_per_unit", value: 40 },
];

describe("tiers", () => {
  it("picks the highest tier reached by the quantity", () => {
    expect(tierFor(menuTiers, 1).unitPriceMillimes).toBe(15000);
    expect(tierFor(menuTiers, 4).unitPriceMillimes).toBe(15000);
    expect(tierFor(menuTiers, 5).unitPriceMillimes).toBe(12000);
    expect(tierFor(menuTiers, 24).unitPriceMillimes).toBe(10000);
    expect(tierFor(menuTiers, 1000).unitPriceMillimes).toBe(8500);
  });
  it("enforces minimum quantity and valid integers", () => {
    expect(() => tierFor(cardTiers, 50)).toThrow(PricingError);
    expect(() => tierFor(menuTiers, 0)).toThrow(PricingError);
    expect(() => tierFor(menuTiers, 2.5)).toThrow(PricingError);
    expect(() => tierFor([], 1)).toThrow(PricingError);
    expect(minimumQuantity(cardTiers)).toBe(100);
    expect(minimumQuantity(menuTiers, 3)).toBe(3);
  });
});

describe("priceLine", () => {
  it("uses defaults and the tier price", () => {
    const q = priceLine({ tiers: menuTiers, options: menuOptions, selection: {}, quantity: 10 });
    expect(q.unitPriceMillimes).toBe(10000);
    expect(q.lineTotalMillimes).toBe(100000);
  });
  it("adds per-unit, flat options and the design fee", () => {
    const q = priceLine({
      tiers: menuTiers,
      options: menuOptions,
      selection: { size: "a3", finish: "laminated", setup: "rush" },
      quantity: 5,
      designMode: "we_design",
      designFeeMillimes: 30000,
    });
    expect(q.unitPriceMillimes).toBe(12000 + 6000 + 2500);
    expect(q.flatFeesMillimes).toBe(20000);
    expect(q.designFeeMillimes).toBe(30000);
    expect(q.lineTotalMillimes).toBe(20500 * 5 + 20000 + 30000);
  });
  it("does not charge the design fee for own files", () => {
    const q = priceLine({ tiers: menuTiers, options: menuOptions, selection: {}, quantity: 1, designMode: "own_file", designFeeMillimes: 30000 });
    expect(q.lineTotalMillimes).toBe(15000);
  });
  it("applies multipliers before per-unit additions, rounding to millimes", () => {
    const q = priceLine({ tiers: cardTiers, options: cardOptions, selection: { sides: "recto_verso", finish: "soft_touch" }, quantity: 500 });
    expect(q.unitPriceMillimes).toBe(Math.round((120 * 1300) / 1000) + 40); // 156 + 40
    expect(q.lineTotalMillimes).toBe(196 * 500);
    expect(Number.isInteger(q.lineTotalMillimes)).toBe(true);
  });
  it("rejects unknown options and quantities below the product minimum", () => {
    expect(() => priceLine({ tiers: menuTiers, options: menuOptions, selection: { size: "a0" }, quantity: 1 })).toThrow(PricingError);
    expect(() => priceLine({ tiers: menuTiers, options: menuOptions, selection: { color: "red" }, quantity: 1 })).toThrow(PricingError);
    expect(() => priceLine({ tiers: menuTiers, options: menuOptions, selection: {}, quantity: 2, productMinQuantity: 3 })).toThrow(PricingError);
  });
  it("computes default selection per group", () => {
    expect(defaultSelection(menuOptions)).toEqual({ size: "a4", finish: "matte", setup: "none" });
    expect(defaultSelection(cardOptions)).toEqual({ sides: "recto", finish: "soft_touch" });
  });
});

describe("packs", () => {
  it("pack price must be below the sum of its items", () => {
    const items = [
      { quote: priceLine({ tiers: menuTiers, options: menuOptions, selection: {}, quantity: 5, designMode: "we_design", designFeeMillimes: 30000 }) },
      { quote: priceLine({ tiers: cardTiers, options: cardOptions, selection: {}, quantity: 500, designMode: "we_design", designFeeMillimes: 20000 }) },
    ];
    const value = packComponentsValue(items, 300000);
    expect(value).toBe(5 * 12000 + 30000 + 500 * 160 + 20000 + 300000);
    expect(validatePackPrice(value - 1, value)).toEqual({ ok: true, savingsMillimes: 1 });
    expect(validatePackPrice(value, value).ok).toBe(false);
    expect(validatePackPrice(0, value).ok).toBe(false);
  });
});

describe("deposit & totals", () => {
  it("rounds the deposit to 100 millimes and caps it", () => {
    expect(depositFor(162000, 40)).toBe(64800);
    expect(depositFor(155555, 40)).toBe(62200);
    expect(depositFor(1000, 0)).toBe(0);
    expect(depositFor(1234, 100)).toBe(1234);
    expect(depositFor(150, 99)).toBe(100);
  });
  it("computes order totals", () => {
    const t = computeOrderTotals({ lineTotals: [155000, 60000], deliveryFeeMillimes: 7000, depositPercent: 40 });
    expect(t.subtotalMillimes).toBe(215000);
    expect(t.totalMillimes).toBe(222000);
    expect(t.depositMillimes).toBe(88800);
    expect(t.balanceMillimes).toBe(222000 - 88800);
    expect(t.depositMillimes + t.balanceMillimes).toBe(t.totalMillimes);
  });
  it("includes extra fees", () => {
    const t = computeOrderTotals({ lineTotals: [100000], deliveryFeeMillimes: 8000, depositPercent: 40, extraFeesMillimes: 15000 });
    expect(t.totalMillimes).toBe(123000);
  });
  it("charges extra revision rounds beyond the free ones", () => {
    expect(revisionFee(0, 2, 15000)).toBe(0);
    expect(revisionFee(1, 2, 15000)).toBe(0);
    expect(revisionFee(2, 2, 15000)).toBe(15000);
    expect(revisionFee(5, 2, 15000)).toBe(15000);
  });
});
