import type { MenuOrderItemOption } from "@/db/schema";
import { priceWithOptions, type OptionGroupDef } from "@/lib/menu-options";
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

/** Unit price includes the chosen option supplements; `options` is the snapshot stored on the order item. */
export type PricedLine<L extends CartLine = CartLine> = L & { priceMillimes: number; options: MenuOrderItemOption[] };

type OptionLine = CartLine & { optionIds?: readonly string[] };

export type PriceCartResult<L extends CartLine = CartLine> =
  | { ok: true; lines: PricedLine<L>[]; total: number }
  | { ok: false; error: "item_unavailable" | "options_changed"; unavailableIds: string[] }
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
export function priceCart<L extends OptionLine>(
  lines: L[],
  items: PricingItem[],
  ctx: {
    menu: PricingMenu;
    timePrices: boolean;
    now: Date;
    /** Option groups per item id; items without an entry have no options. */
    groups?: ReadonlyMap<string, OptionGroupDef[]>;
    /** Locale of the option-name snapshot. */
    locale?: string;
  },
): PriceCartResult<L> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const nowMin = tunisMinutes(ctx.now);
  const unavailable = new Set<string>();
  const optionErrors = new Set<string>();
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
    // Unit price = item price (time pricing as above) + deltas of the chosen options.
    const line = priceWithOptions(price, ctx.groups?.get(l.menuItemId) ?? [], l.optionIds ?? [], ctx.locale ?? "fr");
    if (!line.ok) {
      (line.error === "item_unavailable" ? unavailable : optionErrors).add(l.menuItemId);
      return { ...l, priceMillimes: 0, options: [] };
    }
    return { ...l, priceMillimes: line.unitMillimes, options: line.options };
  });
  if (unavailable.size) return { ok: false, error: "item_unavailable", unavailableIds: [...unavailable] };
  if (optionErrors.size) return { ok: false, error: "options_changed", unavailableIds: [...optionErrors] };
  const total = sumTotal(priced);
  if (!total.ok) return { ok: false, error: "amount_too_large" };
  return { ok: true, lines: priced, total: total.total };
}
