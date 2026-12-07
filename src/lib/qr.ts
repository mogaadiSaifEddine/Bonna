import "server-only";
import { PDFDocument, rgb } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";

export type QrOptions = {
  fg: string; // "#rrggbb"
  bg: string;
  /** PNG bytes of a centre logo (forces error correction H). */
  logo?: Buffer | null;
  /** Quiet zone in modules (spec minimum is 4). */
  margin?: number;
};

const MM_TO_PT = 72 / 25.4;
const hexRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

function matrix(text: string, withLogo: boolean) {
  const qr = QRCode.create(text, { errorCorrectionLevel: withLogo ? "H" : "M" });
  const size = qr.modules.size;
  const data = qr.modules.data;
  return { size, dark: (x: number, y: number) => data[y * size + x] === 1 };
}

/** Logo box: ≤ 22 % of the code width keeps H-level codes readable. */
const LOGO_RATIO = 0.22;

/** Horizontal runs of dark modules, skipping the logo area. */
function runs(m: ReturnType<typeof matrix>, hole: { from: number; to: number } | null) {
  const out: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < m.size; y++) {
    let start = -1;
    for (let x = 0; x <= m.size; x++) {
      const inHole = hole && x >= hole.from && x < hole.to && y >= hole.from && y < hole.to;
      const on = x < m.size && m.dark(x, y) && !inHole;
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        out.push({ x: start, y, w: x - start });
        start = -1;
      }
    }
  }
  return out;
}

function logoHole(size: number) {
  const n = Math.ceil(size * LOGO_RATIO) | 1; // odd → centred
  const from = Math.floor((size - n) / 2);
  return { from, to: from + n, n };
}

/** Vector SVG (crisp at any size). */
export function qrSvg(text: string, o: QrOptions): string {
  const m = matrix(text, !!o.logo);
  const margin = o.margin ?? 4;
  const total = m.size + margin * 2;
  const hole = o.logo ? logoHole(m.size) : null;
  const d = runs(m, hole).map((r) => `M${r.x + margin} ${r.y + margin}h${r.w}v1h-${r.w}z`).join("");
  let logo = "";
  if (o.logo && hole) {
    const pad = 0.5;
    const x = hole.from + margin + pad, w = hole.n - pad * 2;
    logo = `<rect x="${hole.from + margin}" y="${hole.from + margin}" width="${hole.n}" height="${hole.n}" rx="1" fill="${o.bg}"/>` +
      `<image x="${x}" y="${x}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${o.logo.toString("base64")}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${o.bg}"/><path fill="${o.fg}" d="${d}"/>${logo}</svg>`;
}

export async function qrPng(text: string, o: QrOptions, px: number): Promise<Buffer> {
  const svg = qrSvg(text, o);
  return sharp(Buffer.from(svg), { density: 300 }).resize(px, px, { kernel: "nearest" }).png().toBuffer();
}

/**
 * Print-ready PDF: vector modules, page = trim + bleed on each side (+ slug
 * area for crop marks). TrimBox / BleedBox are set for the printer's RIP.
 */
export async function qrPdf(
  text: string,
  o: QrOptions,
  print: { sizeMm: number; bleedMm: number; cropMarks: boolean },
): Promise<Uint8Array> {
  const m = matrix(text, !!o.logo);
  const margin = o.margin ?? 4;
  const total = m.size + margin * 2;
  const trim = print.sizeMm * MM_TO_PT;
  const bleed = print.bleedMm * MM_TO_PT;
  const slug = print.cropMarks ? 8 * MM_TO_PT : 0;
  const pageSize = trim + 2 * bleed + 2 * slug;
  const origin = slug + bleed; // trim box origin
  const mod = trim / total;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`QR ${text}`);
  pdf.setCreator("Bonna");
  const page = pdf.addPage([pageSize, pageSize]);
  page.setTrimBox(origin, origin, trim, trim);
  page.setBleedBox(slug, slug, trim + 2 * bleed, trim + 2 * bleed);

  // Background extends into the bleed.
  page.drawRectangle({ x: slug, y: slug, width: trim + 2 * bleed, height: trim + 2 * bleed, color: hexRgb(o.bg) });
  const hole = o.logo ? logoHole(m.size) : null;
  const fg = hexRgb(o.fg);
  for (const r of runs(m, hole)) {
    page.drawRectangle({
      x: origin + (r.x + margin) * mod,
      y: origin + trim - (r.y + margin + 1) * mod, // PDF origin is bottom-left
      width: r.w * mod,
      height: mod,
      color: fg,
    });
  }
  if (o.logo && hole) {
    const png = await pdf.embedPng(await sharp(o.logo).resize(600, 600, { fit: "contain", background: o.bg }).png().toBuffer());
    const pad = 0.5 * mod;
    const x = origin + (hole.from + margin) * mod + pad;
    const w = hole.n * mod - 2 * pad;
    page.drawImage(png, { x, y: origin + trim - (hole.from + margin) * mod - pad - w, width: w, height: w });
  }
  if (print.cropMarks) {
    const len = 5 * MM_TO_PT, gap = bleed + 1 * MM_TO_PT, k = rgb(0, 0, 0), t = 0.25;
    const lo = origin, hi = origin + trim;
    for (const x of [lo, hi]) {
      page.drawLine({ start: { x, y: lo - gap }, end: { x, y: lo - gap - len }, thickness: t, color: k });
      page.drawLine({ start: { x, y: hi + gap }, end: { x, y: hi + gap + len }, thickness: t, color: k });
    }
    for (const y of [lo, hi]) {
      page.drawLine({ start: { x: lo - gap, y }, end: { x: lo - gap - len, y }, thickness: t, color: k });
      page.drawLine({ start: { x: hi + gap, y }, end: { x: hi + gap + len, y }, thickness: t, color: k });
    }
  }
  return pdf.save();
}
