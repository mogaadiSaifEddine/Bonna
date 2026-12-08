import { describe, expect, it } from "vitest";
import { normalizeTnPhone } from "@/lib/whatsapp";

describe("normalizeTnPhone (takeaway phone)", () => {
  it("accepts local and international Tunisian numbers", () => {
    expect(normalizeTnPhone("96 554 298")).toBe("21696554298");
    expect(normalizeTnPhone("+216 96 554 298")).toBe("21696554298");
    expect(normalizeTnPhone("00216 96554298")).toBe("21696554298");
  });

  it("accepts foreign numbers with a country code", () => {
    expect(normalizeTnPhone("+33 6 12 34 56 78")).toBe("33612345678");
  });

  it("rejects empty, short and malformed numbers", () => {
    expect(normalizeTnPhone("")).toBeNull();
    expect(normalizeTnPhone("1234")).toBeNull();
    expect(normalizeTnPhone("abc")).toBeNull();
  });
});
