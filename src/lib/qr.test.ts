import jsQR from "jsqr";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { qrPdf, qrPng, qrSvg } from "./qr";

const url = "https://bonna.tn/r/abc123";

async function decode(png: Buffer) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null;
}

describe("qr", () => {
  it("renders an SVG with the chosen colors", () => {
    const svg = qrSvg(url, { fg: "#112233", bg: "#ffffff" });
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('fill="#112233"');
    expect(svg).not.toContain("<image");
  });

  it("renders a PNG of the requested size", async () => {
    const png = await qrPng(url, { fg: "#000000", bg: "#ffffff" }, 512);
    const meta = await sharp(png).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 512, 512]);
    expect(await decode(png)).toBe(url);
  });

  it("embeds a logo with high error correction", async () => {
    const logo = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#ff0000" } }).png().toBuffer();
    expect(qrSvg(url, { fg: "#000000", bg: "#ffffff", logo })).toContain("<image");
    // Still scannable with the logo in the middle, and with brand colors.
    expect(await decode(await qrPng(url, { fg: "#7c2d12", bg: "#fff7ed", logo }, 600))).toBe(url);
  });

  it("produces a print PDF with bleed and trim boxes", async () => {
    const bytes = await qrPdf(url, { fg: "#000000", bg: "#ffffff" }, { sizeMm: 50, bleedMm: 3, cropMarks: true });
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPage(0);
    const mm = (pt: number) => Math.round((pt * 25.4) / 72);
    expect(mm(page.getTrimBox().width)).toBe(50);
    expect(mm(page.getBleedBox().width)).toBe(56);
    expect(mm(page.getWidth())).toBe(72); // + 8 mm slug each side for crop marks
  });
});

describe("qr styles", () => {
  it.each(["dots", "rounded"] as const)("%s style still decodes (PNG)", async (style) => {
    const png = await qrPng(url, { fg: "#000000", bg: "#ffffff", style }, 800);
    expect(await decode(png)).toBe(url);
  });
  it("styled PDF renders", async () => {
    for (const style of ["dots", "rounded"] as const) {
      const bytes = await qrPdf(url, { fg: "#000000", bg: "#ffffff", style }, { sizeMm: 50, bleedMm: 3, cropMarks: false });
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    }
  });
});
