import { describe, expect, it } from "vitest";
import {
  MENU_ORDER_STATUSES,
  canTransition,
  checkTransition,
  checkCartShape,
  generateTableToken,
  inWindow,
  resolveItemPrice,
  sumTotal,
  isFinalStatus,
  isStaleTab,
  isValidTableToken,
  type MenuOrderStatus,
} from "@/lib/menu-orders";
import { PLAN_FEATURES } from "@/lib/menu-plans";

describe("order status machine", () => {
  it("allows the documented transitions", () => {
    expect(canTransition("pending", "accepted")).toBe(true);
    expect(canTransition("pending", "rejected")).toBe(true);
    expect(canTransition("accepted", "preparing")).toBe(true);
    expect(canTransition("accepted", "ready")).toBe(true);
    expect(canTransition("accepted", "cancelled")).toBe(true);
    expect(canTransition("preparing", "ready")).toBe(true);
    expect(canTransition("preparing", "cancelled")).toBe(true);
    expect(canTransition("ready", "served")).toBe(true);
  });

  it("rejects every other transition, including skipping or going backwards", () => {
    expect(canTransition("pending", "ready")).toBe(false);
    expect(canTransition("pending", "served")).toBe(false);
    expect(canTransition("accepted", "pending")).toBe(false);
    expect(canTransition("preparing", "accepted")).toBe(false);
    expect(canTransition("ready", "cancelled")).toBe(false);
    expect(canTransition("ready", "preparing")).toBe(false);
  });

  it("treats rejected, cancelled and served as final", () => {
    for (const s of ["rejected", "cancelled", "served"] as const) {
      expect(isFinalStatus(s)).toBe(true);
      for (const to of MENU_ORDER_STATUSES) expect(canTransition(s, to)).toBe(false);
    }
    expect(isFinalStatus("pending")).toBe(false);
  });

  it("requires a reason for reject and cancel", () => {
    expect(checkTransition("pending", "rejected")).toEqual({ ok: false, error: "reason_required" });
    expect(checkTransition("pending", "rejected", "   ")).toEqual({ ok: false, error: "reason_required" });
    expect(checkTransition("pending", "rejected", "Out of stock")).toEqual({ ok: true });
    expect(checkTransition("accepted", "cancelled", null)).toEqual({ ok: false, error: "reason_required" });
    expect(checkTransition("accepted", "cancelled", "Customer left")).toEqual({ ok: true });
  });

  it("reports invalid transitions before checking the reason", () => {
    expect(checkTransition("served", "cancelled")).toEqual({ ok: false, error: "invalid_transition" });
  });

  it("has no dead-end non-final status", () => {
    for (const s of MENU_ORDER_STATUSES) {
      if (!isFinalStatus(s)) expect(MENU_ORDER_STATUSES.some((to: MenuOrderStatus) => canTransition(s, to))).toBe(true);
    }
  });
});

describe("table tokens", () => {
  it("generates valid, distinct, unguessable-length tokens", () => {
    const a = generateTableToken();
    const b = generateTableToken();
    expect(a).toHaveLength(16);
    expect(isValidTableToken(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("rejects short, empty or non-alphanumeric tokens", () => {
    expect(isValidTableToken("")).toBe(false);
    expect(isValidTableToken("short")).toBe(false);
    expect(isValidTableToken("UPPER-CASE-TOKEN")).toBe(false);
    expect(isValidTableToken("7")).toBe(false);
  });
});

describe("stale tabs", () => {
  const opened = new Date("2026-12-07T08:00:00Z");
  it("is fresh within 12 hours and stale after", () => {
    expect(isStaleTab(opened, new Date("2026-12-07T19:00:00Z"))).toBe(false);
    expect(isStaleTab(opened, new Date("2026-12-07T20:00:01Z"))).toBe(true);
  });
});

describe("plan gating", () => {
  it("allows ordering only on premium", () => {
    expect(PLAN_FEATURES.premium.ordering).toBe(true);
    expect(PLAN_FEATURES.standard.ordering).toBe(false);
    expect(PLAN_FEATURES.basic.ordering).toBe(false);
  });
});

describe("prices", () => {
  const lunch = { start: "12:00", end: "15:00" };
  const dinner = { start: "19:00", end: "23:30" };
  const windows = { lunch, dinner };
  const prices = { regular: null, lunch: 9000, dinner: 14000 };

  it("uses the lunch price in the lunch window and dinner price in the dinner window", () => {
    expect(resolveItemPrice(prices, windows, { timePrices: true, nowMin: 13 * 60 })).toBe(9000);
    expect(resolveItemPrice(prices, windows, { timePrices: true, nowMin: 20 * 60 })).toBe(14000);
  });

  it("falls back outside the windows and ignores time prices without the plan feature", () => {
    expect(resolveItemPrice(prices, windows, { timePrices: true, nowMin: 16 * 60 })).toBe(9000);
    expect(resolveItemPrice({ regular: 5000, lunch: null, dinner: null }, windows, { timePrices: false, nowMin: 13 * 60 })).toBe(5000);
    expect(resolveItemPrice({ regular: 5000, lunch: 9000, dinner: null }, windows, { timePrices: false, nowMin: 13 * 60 })).toBe(5000);
  });

  it("handles windows that wrap midnight", () => {
    const late = { start: "22:00", end: "02:00" };
    expect(inWindow(23 * 60, late)).toBe(true);
    expect(inWindow(1 * 60, late)).toBe(true);
    expect(inWindow(12 * 60, late)).toBe(false);
    expect(inWindow(12 * 60, { start: null, end: null })).toBe(false);
  });

  it("checks cart shape and totals", () => {
    expect(checkCartShape([])).toBe("empty_cart");
    expect(checkCartShape([{ menuItemId: "a", quantity: 0 }])).toBe("quantity_out_of_range");
    expect(checkCartShape([{ menuItemId: "a", quantity: 21 }])).toBe("quantity_out_of_range");
    expect(checkCartShape([{ menuItemId: "a", quantity: 2 }])).toBeNull();
    expect(sumTotal([{ priceMillimes: 12500, quantity: 2 }, { priceMillimes: 1000, quantity: 1 }])).toEqual({ ok: true, total: 26000 });
    expect(sumTotal([{ priceMillimes: 100_000_000, quantity: 2 }])).toEqual({ ok: false });
  });
});

describe("edge cases from the Orders v1 plan", () => {
  it("rejects carts over the line cap and non-integer quantities", () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ menuItemId: `m${i}`, quantity: 1 }));
    expect(checkCartShape(many)).toBe("too_many_lines");
    expect(checkCartShape(Array.from({ length: 50 }, (_, i) => ({ menuItemId: `m${i}`, quantity: 1 })))).toBeNull();
    expect(checkCartShape([{ menuItemId: "a", quantity: 1.5 }])).toBe("quantity_out_of_range");
  });

  it("accepts only well-formed table tokens", () => {
    expect(isValidTableToken("abcdefghjk")).toBe(true);
    expect(isValidTableToken("short")).toBe(false);
    expect(isValidTableToken("ABCDEFGHIJK")).toBe(false);
    expect(isValidTableToken("abc-def-ghi")).toBe(false);
    expect(isValidTableToken("a".repeat(65))).toBe(false);
  });

  it("returns no price for an item without any price", () => {
    const windows = { lunch: { start: "12:00", end: "15:00" }, dinner: { start: "19:00", end: "23:30" } };
    expect(resolveItemPrice({ regular: null, lunch: null, dinner: null }, windows, { timePrices: true, nowMin: 13 * 60 })).toBeNull();
    expect(resolveItemPrice({ regular: null, lunch: null, dinner: null }, windows, { timePrices: false, nowMin: 13 * 60 })).toBeNull();
  });
});
