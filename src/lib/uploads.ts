import "server-only";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { db } from "@/db";
import { uploads, type PreflightResult } from "@/db/schema";
import { env } from "@/lib/env";
import { newStorageKey, storage } from "@/lib/storage";

export const MIME = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  svg: "image/svg+xml",
} as const;

export const IMAGE_TYPES = [MIME.png, MIME.jpeg, MIME.webp];
export const DOC_TYPES = [...IMAGE_TYPES, MIME.pdf];

/** Detects the real file type from magic bytes (never trust the client's MIME). */
export function sniffMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return MIME.png;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return MIME.jpeg;
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return MIME.webp;
  if (buf.toString("ascii", 0, 5) === "%PDF-") return MIME.pdf;
  return null;
}

export class UploadError extends Error {
  constructor(public code: "empty" | "too_large" | "bad_type" | "corrupt") {
    super(code);
  }
}

export type SavedUpload = typeof uploads.$inferSelect;

export async function saveUpload(opts: {
  file: File;
  kind: (typeof uploads.$inferInsert)["kind"];
  visibility?: "public" | "private";
  ownerUserId?: string | null;
  orderId?: string | null;
  allowed?: readonly string[];
  maxBytes?: number;
  /** Re-encode raster images to WebP (menu photos, logos): strips EXIF, smaller files. */
  optimizeImage?: { maxWidth: number };
}): Promise<SavedUpload> {
  const maxBytes = opts.maxBytes ?? env().UPLOAD_MAX_BYTES;
  if (!opts.file || opts.file.size === 0) throw new UploadError("empty");
  if (opts.file.size > maxBytes) throw new UploadError("too_large");
  let data: Buffer = Buffer.from(await opts.file.arrayBuffer());
  let mime = sniffMime(data);
  const allowed = opts.allowed ?? DOC_TYPES;
  if (!mime || !allowed.includes(mime)) throw new UploadError("bad_type");

  let width: number | undefined, height: number | undefined, dpi: number | undefined, pages: number | undefined;
  let filename = opts.file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
  try {
    if (mime === MIME.pdf) {
      const pdf = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
      pages = pdf.getPageCount();
      const size = pdf.getPage(0).getSize(); // points
      width = Math.round(size.width);
      height = Math.round(size.height);
    } else {
      if (opts.optimizeImage) {
        data = await sharp(data).rotate().resize({ width: opts.optimizeImage.maxWidth, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
        mime = MIME.webp;
        filename = filename.replace(/\.\w+$/, "") + ".webp";
      }
      const meta = await sharp(data).metadata();
      width = meta.width;
      height = meta.height;
      dpi = meta.density ? Math.round(meta.density) : undefined;
    }
  } catch {
    throw new UploadError("corrupt");
  }

  const key = newStorageKey(opts.kind, filename);
  await storage().put(key, data, mime);
  const [row] = await db
    .insert(uploads)
    .values({
      ownerUserId: opts.ownerUserId ?? null,
      orderId: opts.orderId ?? null,
      kind: opts.kind,
      visibility: opts.visibility ?? "private",
      storageKey: key,
      filename,
      mimeType: mime,
      sizeBytes: data.length,
      width,
      height,
      dpi,
      pages,
    })
    .returning();
  return row;
}

const MM_PER_INCH = 25.4;
const PT_PER_MM = 72 / MM_PER_INCH;

/**
 * Print pre-flight for "I have my file" uploads.
 * Raster: effective DPI at the trim+bleed size must be ≥ 300 (warning ≥ 200, error below).
 * PDF: page size must match trim (+bleed) within 2 mm.
 */
export function preflight(
  upload: Pick<SavedUpload, "mimeType" | "width" | "height" | "dpi" | "pages">,
  spec: { widthMm?: number; heightMm?: number; bleedMm?: number } | null | undefined,
): PreflightResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const w = spec?.widthMm, h = spec?.heightMm, bleed = spec?.bleedMm ?? 0;
  if (!upload.width || !upload.height) {
    return { ok: false, warnings, errors: ["unreadable"] };
  }

  if (upload.mimeType === MIME.pdf) {
    if (w && h) {
      const pw = upload.width / PT_PER_MM, ph = upload.height / PT_PER_MM;
      const fits = (a: number, b: number) =>
        (Math.abs(pw - a) <= 2 && Math.abs(ph - b) <= 2) || (Math.abs(pw - b) <= 2 && Math.abs(ph - a) <= 2);
      if (fits(w + 2 * bleed, h + 2 * bleed)) {
        // perfect: trim + bleed
      } else if (fits(w, h)) {
        if (bleed > 0) warnings.push("no_bleed");
      } else {
        errors.push("wrong_size");
      }
    }
    if ((upload.pages ?? 1) > 2) warnings.push("many_pages");
    return { ok: errors.length === 0, warnings, errors, widthPx: upload.width, heightPx: upload.height };
  }

  // Raster image: effective DPI against the printed size.
  let effectiveDpi: number | undefined = upload.dpi ?? undefined;
  if (w && h) {
    const landscapeFile = upload.width >= upload.height;
    const landscapeSpec = w >= h;
    const [sw, sh] = landscapeFile === landscapeSpec ? [w + 2 * bleed, h + 2 * bleed] : [h + 2 * bleed, w + 2 * bleed];
    effectiveDpi = Math.floor(Math.min(upload.width / (sw / MM_PER_INCH), upload.height / (sh / MM_PER_INCH)));
    const ratioFile = upload.width / upload.height, ratioSpec = sw / sh;
    if (Math.abs(ratioFile - ratioSpec) / ratioSpec > 0.05) warnings.push("aspect_ratio");
  }
  if (effectiveDpi !== undefined) {
    if (effectiveDpi < 200) errors.push("low_dpi");
    else if (effectiveDpi < 300) warnings.push("low_dpi");
  } else {
    warnings.push("unknown_dpi");
  }
  return { ok: errors.length === 0, warnings, errors, widthPx: upload.width, heightPx: upload.height, dpi: effectiveDpi };
}
