import { describe, expect, it } from "vitest";
import { ORDER_LIMITS } from "@/lib/order-rules";
import { isOrderable, priceCart, type PricingItem } from "@/lib/order-pricing";

const item = (id: string, over: Partial<PricingItem> = {}): PricingItem => ({
  id,
  available: true,
  unavailableUntil: null,
  categoryActive: true,
  priceMillimes: 10_000,
  priceLunchMillimes: null,
  priceDinnerMillimes: null,
  ...over,
});
const menu = { lunchStart: "12:00", lunchEnd: "15:00", dinnerStart: "19:00", dinnerEnd: "23:00" };
// 13:30 in Tunis (UTC+1) = 12:30 UTC.
const LUNCH = new Date("2026-12-08T12:30:00Z");
const EVENING = new Date("2026-12-08T20:00:00Z");

describe("priceCart (shared by diner and staff orders)", () => {
  it("prices lines from the database rows and sums the total", () => {
    const res = priceCart(
      [
        { menuItemId: "a", quantity: 2, note: "sans oignons" },
        { menuItemId: "b", quantity: 1 },
      ],
      [item("a", { priceMillimes: 12_500 }), item("b", { priceMillimes: 3_000 })],
      { menu, timePrices: false, now: LUNCH },
    );
    expect(res).toEqual({
      ok: true,
      total: 28_000,
      lines: [
        { menuItemId: "a", quantity: 2, note: "sans oignons", priceMillimes: 12_500, options: [] },
        { menuItemId: "b", quantity: 1, priceMillimes: 3_000, options: [] },
      ],
    });
  });

  it("adds option supplements to the unit price and snapshots them", () => {
    const groups = new Map([
      [
        "a",
        [
          {
            id: "g1",
            name: { fr: "Suppléments", en: "Extras" },
            multiple: true,
            required: false,
            minSelect: 0,
            maxSelect: null,
            options: [
              { id: "o1", name: { fr: "Frites", en: "Fries" }, priceDeltaMillimes: 3_000, available: true },
              { id: "o2", name: { fr: "Salade", en: "Salad" }, priceDeltaMillimes: 2_500, available: false },
            ],
          },
        ],
      ],
    ]);
    const ok = priceCart([{ menuItemId: "a", quantity: 2, optionIds: ["o1"] }], [item("a")], { menu, timePrices: false, now: LUNCH, groups, locale: "en" });
    expect(ok.ok && ok.total).toBe(26_000);
    expect(ok.ok && ok.lines[0].options).toEqual([{ group: "Extras", name: "Fries", priceDeltaMillimes: 3_000 }]);
    // An unavailable option is reported as options_changed, never silently dropped.
    const bad = priceCart([{ menuItemId: "a", quantity: 1, optionIds: ["o2"] }], [item("a")], { menu, timePrices: false, now: LUNCH, groups });
    expect(bad).toEqual({ ok: false, error: "options_changed", unavailableIds: ["a"] });
  });

  it("keeps extra line fields (room for option groups later)", () => {
    const res = priceCart([{ menuItemId: "a", quantity: 1, key: "a:large" }], [item("a")], { menu, timePrices: false, now: LUNCH });
    expect(res.ok && res.lines[0].key).toBe("a:large");
  });

  it("applies time prices only when the plan has them", () => {
    const rows = [item("a", { priceMillimes: 10_000, priceLunchMillimes: 8_000, priceDinnerMillimes: 14_000 })];
    const line = [{ menuItemId: "a", quantity: 1 }];
    expect(priceCart(line, rows, { menu, timePrices: true, now: LUNCH })).toMatchObject({ ok: true, total: 8_000 });
    expect(priceCart(line, rows, { menu, timePrices: true, now: EVENING })).toMatchObject({ ok: true, total: 14_000 });
    expect(priceCart(line, rows, { menu, timePrices: false, now: EVENING })).toMatchObject({ ok: true, total: 10_000 });
  });

  it("reports every unavailable item at once (missing, hidden, sold out, snoozed, unpriced)", () => {
    const now = LUNCH;
    const rows = [
      item("ok"),
      item("off", { available: false }),
      item("hidden", { categoryActive: false }),
      item("snoozed", { unavailableUntil: new Date(now.getTime() + 60_000) }),
      item("noprice", { priceMillimes: null }),
    ];
    const res = priceCart(
      ["ok", "off", "hidden", "snoozed", "noprice", "ghost", "off"].map((id) => ({ menuItemId: id, quantity: 1 })),
      rows,
      { menu, timePrices: false, now },
    );
    expect(res.ok).toBe(false);
    if (!res.ok && res.error === "item_unavailable") {
      expect(res.unavailableIds.sort()).toEqual(["ghost", "hidden", "noprice", "off", "snoozed"]);
    } else {
      throw new Error("expected item_unavailable");
    }
  });

  it("an expired snooze makes the item orderable again", () => {
    expect(isOrderable(item("a", { unavailableUntil: new Date(LUNCH.getTime() - 1) }), LUNCH)).toBe(true);
  });

  it("refuses totals above the cap", () => {
    const res = priceCart([{ menuItemId: "a", quantity: 20 }], [item("a", { priceMillimes: ORDER_LIMITS.maxOrderMillimes })], { menu, timePrices: false, now: LUNCH });
    expect(res).toEqual({ ok: false, error: "amount_too_large" });
  });

  it("never trusts a client price field", () => {
    const res = priceCart([{ menuItemId: "a", quantity: 1, priceMillimes: 1 } as { menuItemId: string; quantity: number }], [item("a", { priceMillimes: 9_000 })], {
      menu,
      timePrices: false,
      now: LUNCH,
    });
    expect(res).toMatchObject({ ok: true, total: 9_000 });
  });
});
