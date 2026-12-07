import { describe, expect, it } from "vitest";
import {
  MENU_ORDER_STATUSES,
  canTransition,
  checkTransition,
  generateTableToken,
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
