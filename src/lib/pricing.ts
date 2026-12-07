/**
 * Pricing engine. Pure functions, integer millimes only (no floats in results).
 *
 * Line price:
 *   base   = unit price of the highest tier with minQuantity <= quantity
 *   unit   = round(base * Π(multipliers) / 1000^n) + Σ(add_per_unit)
 *   line   = unit * quantity + Σ(add_flat) + designFee (only for "we design it")
 */

export type PriceTier = { minQuantity: number; unitPriceMillimes: number };
export type PricedOption = {
  group: string;
  code: string;
  priceMode: "add_per_unit" | "add_flat" | "multiplier";
  value: number;
  isDefault?: boolean;
};
export type DesignMode = "we_design" | "own_file";

export class PricingError extends Error {
  constructor(
    public code: "no_tiers" | "below_minimum" | "invalid_quantity" | "unknown_option" | "missing_option",
    message: string,
  ) {
    super(message);
  }
}

export function sortTiers(tiers: PriceTier[]): PriceTier[] {
  return [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);
}

/** Minimum orderable quantity = max(product minimum, smallest tier). */
export function minimumQuantity(tiers: PriceTier[], productMin = 1): number {
  const sorted = sortTiers(tiers);
  return Math.max(productMin, sorted[0]?.minQuantity ?? 1);
}

export function tierFor(tiers: PriceTier[], quantity: number): PriceTier {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new PricingError("invalid_quantity", `Invalid quantity: ${quantity}`);
  }
  const sorted = sortTiers(tiers);
  if (sorted.length === 0) throw new PricingError("no_tiers", "Product has no price tiers");
  let match: PriceTier | undefined;
  for (const t of sorted) if (t.minQuantity <= quantity) match = t;
  if (!match) throw new PricingError("below_minimum", `Minimum quantity is ${sorted[0].minQuantity}`);
  return match;
}

/** Groups that must have exactly one selection (every group present in options). */
export function optionGroups(options: PricedOption[]): string[] {
  return [...new Set(options.map((o) => o.group))];
}

/** Default selection: the isDefault option of each group, else the first one. */
export function defaultSelection(options: PricedOption[]): Record<string, string> {
  const sel: Record<string, string> = {};
  for (const group of optionGroups(options)) {
    const inGroup = options.filter((o) => o.group === group);
    sel[group] = (inGroup.find((o) => o.isDefault) ?? inGroup[0]).code;
  }
  return sel;
}

/** Resolves a {group: code} selection into option rows; fills defaults for missing groups. */
export function resolveSelection(options: PricedOption[], selection: Record<string, string>): PricedOption[] {
  const groups = optionGroups(options);
  for (const g of Object.keys(selection)) {
    if (!groups.includes(g)) throw new PricingError("unknown_option", `Unknown option group: ${g}`);
  }
  const defaults = defaultSelection(options);
  return groups.map((group) => {
    const code = selection[group] ?? defaults[group];
    const opt = options.find((o) => o.group === group && o.code === code);
    if (!opt) throw new PricingError("unknown_option", `Unknown option ${group}=${code}`);
    return opt;
  });
}

export type LineQuote = {
  quantity: number;
  tierMinQuantity: number;
  baseUnitMillimes: number;
  unitPriceMillimes: number;
  flatFeesMillimes: number;
  designFeeMillimes: number;
  lineTotalMillimes: number;
};

export function priceLine(input: {
  tiers: PriceTier[];
  options: PricedOption[];
  selection: Record<string, string>;
  quantity: number;
  productMinQuantity?: number;
  designMode?: DesignMode | null;
  designFeeMillimes?: number;
}): LineQuote {
  const min = minimumQuantity(input.tiers, input.productMinQuantity);
  if (input.quantity < min) throw new PricingError("below_minimum", `Minimum quantity is ${min}`);
  const tier = tierFor(input.tiers, input.quantity);
  const selected = resolveSelection(input.options, input.selection);

  let unit = tier.unitPriceMillimes;
  for (const o of selected) if (o.priceMode === "multiplier") unit = Math.round((unit * o.value) / 1000);
  for (const o of selected) if (o.priceMode === "add_per_unit") unit += o.value;
  const flat = selected.filter((o) => o.priceMode === "add_flat").reduce((sum, o) => sum + o.value, 0);
  const designFee = input.designMode === "we_design" ? (input.designFeeMillimes ?? 0) : 0;

  return {
    quantity: input.quantity,
    tierMinQuantity: tier.minQuantity,
    baseUnitMillimes: tier.unitPriceMillimes,
    unitPriceMillimes: unit,
    flatFeesMillimes: flat,
    designFeeMillimes: designFee,
    lineTotalMillimes: unit * input.quantity + flat + designFee,
  };
}

/** Value of a pack's contents if bought separately (with design fees). */
export function packComponentsValue(
  items: { quote: LineQuote }[],
  extrasMillimes = 0,
): number {
  return items.reduce((sum, i) => sum + i.quote.lineTotalMillimes, 0) + extrasMillimes;
}

export function validatePackPrice(packPriceMillimes: number, componentsValueMillimes: number) {
  return {
    ok: packPriceMillimes > 0 && packPriceMillimes < componentsValueMillimes,
    savingsMillimes: componentsValueMillimes - packPriceMillimes,
  };
}

/** Deposit rounded to the nearest 0,100 DT; never more than the total. */
export function depositFor(totalMillimes: number, depositPercent: number): number {
  if (depositPercent <= 0) return 0;
  if (depositPercent >= 100) return totalMillimes;
  const d = Math.round((totalMillimes * depositPercent) / 100 / 100) * 100;
  return Math.min(d, totalMillimes);
}

export type OrderTotals = {
  subtotalMillimes: number;
  deliveryFeeMillimes: number;
  extraFeesMillimes: number;
  totalMillimes: number;
  depositPercent: number;
  depositMillimes: number;
  balanceMillimes: number;
};

export function computeOrderTotals(input: {
  lineTotals: number[];
  deliveryFeeMillimes: number;
  depositPercent: number;
  extraFeesMillimes?: number;
}): OrderTotals {
  const subtotal = input.lineTotals.reduce((a, b) => a + b, 0);
  const extra = input.extraFeesMillimes ?? 0;
  const total = subtotal + input.deliveryFeeMillimes + extra;
  const deposit = depositFor(total, input.depositPercent);
  return {
    subtotalMillimes: subtotal,
    deliveryFeeMillimes: input.deliveryFeeMillimes,
    extraFeesMillimes: extra,
    totalMillimes: total,
    depositPercent: input.depositPercent,
    depositMillimes: deposit,
    balanceMillimes: total - deposit,
  };
}

/** Extra fee for a revision round beyond the free ones (0 if still free). */
export function revisionFee(revisionsUsed: number, freeRevisions: number, feePerRound: number): number {
  return revisionsUsed >= freeRevisions ? feePerRound : 0;
}
