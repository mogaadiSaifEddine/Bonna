import { describe, expect, it } from "vitest";
import { formatTND, parseTND, percentOf } from "./money";

describe("formatTND", () => {
  it("formats millimes with comma decimals", () => {
    expect(formatTND(12500)).toBe("12,500 DT");
    expect(formatTND(0)).toBe("0,000 DT");
    expect(formatTND(5)).toBe("0,005 DT");
    expect(formatTND(-1800)).toBe("-1,800 DT");
  });
  it("groups thousands of dinars with a narrow space", () => {
    expect(formatTND(1234500)).toBe("1 234,500 DT");
  });
  it("can omit the unit", () => {
    expect(formatTND(2000, { withUnit: false })).toBe("2,000");
  });
  it("rejects non-integer amounts", () => {
    expect(() => formatTND(1.5)).toThrow();
  });
});

describe("parseTND", () => {
  it("parses dinar strings into millimes", () => {
    expect(parseTND("12,5")).toBe(12500);
    expect(parseTND("12.500")).toBe(12500);
    expect(parseTND("1 234,250 DT")).toBe(1234250);
    expect(parseTND("0,005")).toBe(5);
  });
  it("rejects garbage", () => {
    expect(() => parseTND("abc")).toThrow();
    expect(() => parseTND("1,2345")).toThrow();
  });
});

describe("percentOf", () => {
  it("rounds to 100 millimes", () => {
    expect(percentOf(160000, 40)).toBe(64000);
    expect(percentOf(155555, 40)).toBe(62200);
  });
});

describe("money (UI)", () => {
  it("wraps the amount in an LTR isolate for RTL contexts", async () => {
    const { money } = await import("./money");
    expect(money(12500)).toBe("⁦12,500 DT⁩");
  });
});
