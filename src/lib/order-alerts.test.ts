import { describe, expect, it } from "vitest";
import { alertDelayMinutes, escalationTemplate, escalationWindowStart, selectEscalations } from "@/lib/order-alerts";

const now = new Date("2026-12-08T12:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000);
const order = (id: string, minutesAgo: number, extra: Partial<{ status: string; alertAfterMinutes: unknown }> = {}) => ({
  id,
  status: "pending",
  createdAt: ago(minutesAgo),
  alertAfterMinutes: 2,
  ...extra,
});

describe("alertDelayMinutes", () => {
  it("defaults to 2 minutes when unset or invalid", () => {
    expect(alertDelayMinutes(undefined)).toBe(2);
    expect(alertDelayMinutes(null)).toBe(2);
    expect(alertDelayMinutes("5")).toBe(2);
    expect(alertDelayMinutes(Number.NaN)).toBe(2);
  });
  it("keeps 0 (off) and clamps to 0..60", () => {
    expect(alertDelayMinutes(0)).toBe(0);
    expect(alertDelayMinutes(-3)).toBe(0);
    expect(alertDelayMinutes(7.4)).toBe(7);
    expect(alertDelayMinutes(500)).toBe(60);
  });
});

describe("selectEscalations", () => {
  it("selects pending orders that waited at least the restaurant's delay", () => {
    const due = selectEscalations([order("a", 1), order("b", 2), order("c", 10)], [], now);
    expect(due.map((o) => o.id)).toEqual(["b", "c"]);
  });

  it("uses each restaurant's own delay and the default when missing", () => {
    const due = selectEscalations(
      [order("five", 4, { alertAfterMinutes: 5 }), order("five-due", 5, { alertAfterMinutes: 5 }), order("default", 3, { alertAfterMinutes: undefined })],
      [],
      now,
    );
    expect(due.map((o) => o.id)).toEqual(["five-due", "default"]);
  });

  it("skips restaurants with alerts off (0)", () => {
    expect(selectEscalations([order("a", 30, { alertAfterMinutes: 0 })], [], now)).toEqual([]);
  });

  it("ignores orders that are no longer pending", () => {
    expect(selectEscalations([order("a", 10, { status: "accepted" }), order("b", 10, { status: "rejected" })], [], now)).toEqual([]);
  });

  it("ignores orders older than the lookback window", () => {
    const due = selectEscalations([order("old", 181), order("edge", 180)], [], now, { lookbackMinutes: 180 });
    expect(due.map((o) => o.id)).toEqual(["edge"]);
  });

  it("alerts once per order: a sent log row suppresses it", () => {
    const log = [{ template: escalationTemplate("a"), status: "sent" }];
    expect(selectEscalations([order("a", 10), order("b", 10)], log, now).map((o) => o.id)).toEqual(["b"]);
  });

  it("retries failed sends up to the attempt limit", () => {
    const failed = (n: number) => Array.from({ length: n }, () => ({ template: escalationTemplate("a"), status: "failed" }));
    expect(selectEscalations([order("a", 10)], failed(2), now, { maxAttempts: 3 })).toHaveLength(1);
    expect(selectEscalations([order("a", 10)], failed(3), now, { maxAttempts: 3 })).toHaveLength(0);
  });

  it("does not confuse log rows of other orders", () => {
    const log = [{ template: escalationTemplate("ab"), status: "sent" }, { template: "renewal:x", status: "sent" }];
    expect(selectEscalations([order("a", 10)], log, now)).toHaveLength(1);
  });

  it("window start is the lookback before now", () => {
    expect(escalationWindowStart(now, 60).toISOString()).toBe("2026-12-08T11:00:00.000Z");
  });
});
