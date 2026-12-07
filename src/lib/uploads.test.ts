import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ storage: () => ({}), newStorageKey: () => "k" }));

const { preflight, sniffMime } = await import("./uploads");

describe("sniffMime", () => {
  it("detects real types from magic bytes", () => {
    expect(sniffMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe("image/png");
    expect(sniffMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image/jpeg");
    expect(sniffMime(Buffer.from("%PDF-1.7 xxxxxxx"))).toBe("application/pdf");
    expect(sniffMime(Buffer.from("RIFF....WEBPVP8 "))).toBe("image/webp");
    expect(sniffMime(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffMime(Buffer.from("MZ executable....."))).toBeNull();
  });
});

describe("preflight", () => {
  const a4 = { widthMm: 210, heightMm: 297, bleedMm: 3 };
  it("accepts 300 DPI images at trim + bleed", () => {
    // (210+6)mm @300dpi = 2551px, (297+6)mm = 3579px
    const r = preflight({ mimeType: "image/png", width: 2552, height: 3580, dpi: 300, pages: null }, a4);
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
    expect(r.dpi).toBeGreaterThanOrEqual(300);
  });
  it("warns between 200 and 300 DPI and errors below 200", () => {
    const warn = preflight({ mimeType: "image/png", width: 2000, height: 2806, dpi: 72, pages: null }, a4);
    expect(warn.ok).toBe(true);
    expect(warn.warnings).toContain("low_dpi");
    const bad = preflight({ mimeType: "image/jpeg", width: 1240, height: 1754, dpi: 150, pages: null }, a4);
    expect(bad.ok).toBe(false);
    expect(bad.errors).toContain("low_dpi");
  });
  it("handles rotated artwork and flags aspect ratio mismatches", () => {
    const rotated = preflight({ mimeType: "image/png", width: 3580, height: 2552, dpi: 300, pages: null }, a4);
    expect(rotated.ok).toBe(true);
    const square = preflight({ mimeType: "image/png", width: 4000, height: 4000, dpi: 300, pages: null }, a4);
    expect(square.warnings).toContain("aspect_ratio");
  });
  it("checks PDF page size against trim/bleed", () => {
    const mmToPt = (mm: number) => Math.round((mm * 72) / 25.4);
    const withBleed = preflight({ mimeType: "application/pdf", width: mmToPt(216), height: mmToPt(303), dpi: null, pages: 2 }, a4);
    expect(withBleed).toMatchObject({ ok: true, warnings: [] });
    const noBleed = preflight({ mimeType: "application/pdf", width: mmToPt(210), height: mmToPt(297), dpi: null, pages: 1 }, a4);
    expect(noBleed.ok).toBe(true);
    expect(noBleed.warnings).toContain("no_bleed");
    const wrong = preflight({ mimeType: "application/pdf", width: mmToPt(148), height: mmToPt(210), dpi: null, pages: 1 }, a4);
    expect(wrong.errors).toContain("wrong_size");
  });
});
