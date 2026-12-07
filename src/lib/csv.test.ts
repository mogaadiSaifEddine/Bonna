import { describe, expect, it } from "vitest";
import { csvAmount, toCsv } from "./csv";

describe("csv", () => {
  it("escapes separators, quotes and formulas", () => {
    const out = toCsv([["a;b", 'say "hi"', "=HYPERLINK(1)", -5, csvAmount(12500)]]);
    expect(out).toBe('﻿"a;b";"say ""hi""";\'=HYPERLINK(1);-5;12,500\r\n');
  });
  it("formats amounts", () => {
    expect(csvAmount(549000)).toBe("549,000");
    expect(csvAmount(250)).toBe("0,250");
  });
});
