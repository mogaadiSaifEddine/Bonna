import { resolveItemPrice, sumTotal, tunisMinutes, type CartLine } from "@/lib/order-rules";

/** A menu item row as loaded for pricing (already scoped to the restaurant's menu). */
export type PricingItem = {
  id: string;
  available: boolean;
  unavailableUntil: Date | null;
  categoryActive: boolean;
  priceMillimes: number | null;
  priceLunchMillimes: number | null;
  priceDinnerMillimes: number | null;
};

export type PricingMenu = {
  lunchStart: string | null;
  lunchEnd: string | null;
  dinnerStart: string | null;
  dinnerEnd: string | null;
};

export type PricedLine<L extends CartLine = CartLine> = L & { priceMillimes: number };

export type PriceCartResult<L extends CartLine = CartLine> =
  | { ok: true; lines: PricedLine<L>[]; total: number }
  | { ok: false; error: "item_unavailable"; unavailableIds: string[] }
  | { ok: false; error: "amount_too_large" };

/** True when the item can be ordered right now. */
export function isOrderable(item: PricingItem | undefined, now: Date): item is PricingItem {
  return !!item && item.categoryActive && item.available && (!item.unavailableUntil || item.unavailableUntil <= now);
}

/**
 * Server-side price recompute shared by diner and staff orders. Prices come from the
 * database rows only (client prices are never trusted); time prices follow the plan and
 * Africa/Tunis time, like the public page. Items that are missing, hidden, unavailable
 * or unpriced are reported together so the client can fix the cart in one go.
 */
export function priceCart<L extends CartLine>(
  lines: L[],
  items: PricingItem[],
  ctx: { menu: PricingMenu; timePrices: boolean; now: Date },
): PriceCartResult<L> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const nowMin = tunisMinutes(ctx.now);
  const unavailable = new Set<string>();
  const priced = lines.map((l) => {
    const it = byId.get(l.menuItemId);
    const price = isOrderable(it, ctx.now)
      ? resolveItemPrice(
          { regular: it.priceMillimes, lunch: it.priceLunchMillimes, dinner: it.priceDinnerMillimes },
          {
            lunch: { start: ctx.menu.lunchStart, end: ctx.menu.lunchEnd },
            dinner: { start: ctx.menu.dinnerStart, end: ctx.menu.dinnerEnd },
          },
          { timePrices: ctx.timePrices, nowMin },
        )
      : null;
    if (price == null) unavailable.add(l.menuItemId);
    return { ...l, priceMillimes: price ?? 0 };
  });
  if (unavailable.size) return { ok: false, error: "item_unavailable", unavailableIds: [...unavailable] };
  const total = sumTotal(priced);
  if (!total.ok) return { ok: false, error: "amount_too_large" };
  return { ok: true, lines: priced, total: total.total };
}
