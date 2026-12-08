import { describe, expect, it } from "vitest";
import {
  activeHours, addDaysStr, averageMillimes, buildHeatmap, compare, dayInZone, fillDaily, heatLevel,
  parseStatsPeriod, peak, rate, splitDuration, statsRange, zoneMidnight,
} from "./restaurant-stats";

describe("parseStatsPeriod", () => {
  it("accepts 7/30/90 and defaults to 30", () => {
    expect(parseStatsPeriod("7")).toBe(7);
    expect(parseStatsPeriod("90")).toBe(90);
    expect(parseStatsPeriod(["30", "7"])).toBe(30);
    expect(parseStatsPeriod("365")).toBe(30);
    expect(parseStatsPeriod(undefined)).toBe(30);
    expect(parseStatsPeriod("abc")).toBe(30);
  });
});

describe("timezone helpers", () => {
  it("uses the Tunis calendar day, not UTC", () => {
    // 23:30 UTC on Dec 7 is 00:30 on Dec 8 in Tunis (UTC+1).
    expect(dayInZone(new Date("2026-12-07T23:30:00Z"))).toBe("2026-12-08");
    expect(dayInZone(new Date("2026-12-07T22:59:00Z"))).toBe("2026-12-07");
  });
  it("finds local midnight", () => {
    expect(zoneMidnight("2026-12-08").toISOString()).toBe("2026-12-07T23:00:00.000Z");
    expect(zoneMidnight("2026-07-01").toISOString()).toBe("2026-06-30T23:00:00.000Z");
  });
  it("handles a DST zone", () => {
    // Paris switches to UTC+2 on 2026-03-29.
    expect(zoneMidnight("2026-03-29", "Europe/Paris").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(zoneMidnight("2026-03-30", "Europe/Paris").toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
  it("adds days across months and years", () => {
    expect(addDaysStr("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysStr("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("statsRange", () => {
  it("covers the last N local days including today and the previous N days", () => {
    const r = statsRange(7, new Date("2026-12-08T10:00:00Z"));
    expect(r.firstDay).toBe("2026-12-02");
    expect(r.lastDay).toBe("2026-12-08");
    expect(r.from.toISOString()).toBe("2026-12-01T23:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-08T23:00:00.000Z");
    expect(r.prevFirstDay).toBe("2026-11-25");
    expect(r.prevFrom.toISOString()).toBe("2026-11-24T23:00:00.000Z");
    expect(r.to.getTime() - r.from.getTime()).toBe(7 * 86_400_000);
    expect(r.from.getTime() - r.prevFrom.getTime()).toBe(7 * 86_400_000);
  });
  it("rolls to the next Tunis day just after local midnight", () => {
    const r = statsRange(30, new Date("2026-12-07T23:05:00Z"));
    expect(r.lastDay).toBe("2026-12-08");
    expect(r.firstDay).toBe("2026-11-09");
  });
});

describe("fillDaily", () => {
  it("returns a continuous series with zeros", () => {
    const s = fillDaily([{ day: "2026-12-03", n: 4 }, { day: "2026-12-03", n: 1 }, { day: "2026-11-01", n: 9 }], { firstDay: "2026-12-02", days: 7 });
    expect(s).toHaveLength(7);
    expect(s[0]).toEqual({ day: "2026-12-02", n: 0 });
    expect(s[1]).toEqual({ day: "2026-12-03", n: 5 });
    expect(s.at(-1)!.day).toBe("2026-12-08");
    expect(s.reduce((a, d) => a + d.n, 0)).toBe(5);
  });
});

describe("compare / averages / rates", () => {
  it("computes delta and percentage", () => {
    expect(compare(120, 100)).toEqual({ current: 120, previous: 100, delta: 20, pct: 20, trend: "up" });
    expect(compare(50, 200)).toMatchObject({ delta: -150, pct: -75, trend: "down" });
    expect(compare(3, 0)).toMatchObject({ pct: null, trend: "up" });
    expect(compare(0, 0)).toMatchObject({ pct: null, trend: "flat" });
    expect(compare(1, 3).pct).toBe(-66.7);
  });
  it("averages millimes as integers", () => {
    expect(averageMillimes(10_000, 3)).toBe(3333);
    expect(averageMillimes(10_000, 0)).toBe(0);
  });
  it("rates with one decimal", () => {
    expect(rate(1, 3)).toBe(33.3);
    expect(rate(0, 0)).toBeNull();
  });
});

describe("heatmap", () => {
  it("builds a Monday-first 7x24 grid", () => {
    const h = buildHeatmap([{ dow: 1, hour: 12, n: 3 }, { dow: 7, hour: 20, n: 5 }, { dow: 7, hour: 20, n: 1 }, { dow: 8, hour: 1, n: 99 }]);
    expect(h.grid).toHaveLength(7);
    expect(h.grid[0][12]).toBe(3);
    expect(h.grid[6][20]).toBe(6);
    expect(h.max).toBe(6);
    expect(h.total).toBe(9);
    expect(activeHours(h.grid)).toEqual({ start: 12, end: 20 });
    expect(peak(h.grid)).toEqual({ dow: 7, hour: 20, n: 6 });
  });
  it("handles an empty grid", () => {
    const h = buildHeatmap([]);
    expect(activeHours(h.grid)).toEqual({ start: 0, end: 23 });
    expect(peak(h.grid)).toBeNull();
  });
  it("buckets intensity", () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(1, 10)).toBe(1);
    expect(heatLevel(5, 10)).toBe(2);
    expect(heatLevel(10, 10)).toBe(4);
    expect(heatLevel(3, 0)).toBe(0);
  });
});

describe("splitDuration", () => {
  it("splits and rounds", () => {
    expect(splitDuration(272.6)).toEqual({ min: 4, sec: 33 });
    expect(splitDuration(-5)).toEqual({ min: 0, sec: 0 });
  });
});
