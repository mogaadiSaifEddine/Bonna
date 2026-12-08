import { eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import sharp from "sharp";
import { z } from "zod";
import { db } from "@/db";
import { restaurants, uploads } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { appUrl } from "@/lib/env";
import { QR_STYLES, qrColorsOk, type QrStyle } from "@/lib/links";
import { qrPng } from "@/lib/qr";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { qrTemplateData } from "@/lib/templates";
import { storage } from "@/lib/storage";
import { restaurantEditAccess } from "@/server/menus";
import { listTables } from "@/server/menu-orders";
import { getUsableTemplate } from "@/server/templates";

/** Same look as the menu QR designer: restaurant colour by default, or a saved QR template; logo optional. */
const query = z.object({
  template: z.uuid().optional(),
  logo: z.enum(["0", "1"]).optional(),
});

const toRgb = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

const A4 = { w: 595.28, h: 841.89 };
const COLS = 2;
const ROWS = 3;
const PAD = 28;

/** A4 sheet: one card per active table with a QR to the menu (table token) and the table label. */
export async function GET(request: Request, ctx: RouteContext<"/api/restaurants/[id]/tables/sheet">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Unauthorized", { status: 401 });
  let access;
  try {
    access = await restaurantEditAccess(user, id);
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  if (!access.staff && !PLAN_FEATURES[access.plan].ordering) return new Response("Forbidden", { status: 403 });

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, id)).limit(1);
  const tables = (await listTables(id)).filter((t) => t.active);

  // QR look: the menu QR designer defaults (restaurant colour on white, square), overridden by a saved template.
  const q = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  const params = q.success ? q.data : {};
  let fg = qrColorsOk(restaurant.primaryColor, "#ffffff") ? restaurant.primaryColor : "#000000";
  let bg = "#ffffff";
  let style: QrStyle = "square";
  let wantLogo = params.logo === "1";
  if (params.template) {
    const tpl = await getUsableTemplate(params.template, user);
    const data = tpl?.kind === "qr" ? qrTemplateData.safeParse(tpl.data) : null;
    if (data?.success) {
      fg = data.data.fg;
      bg = data.data.bg;
      style = QR_STYLES.includes(data.data.style) ? data.data.style : "square";
      if (params.logo === undefined) wantLogo = data.data.logo;
    }
  }
  if (!qrColorsOk(fg, bg)) {
    fg = "#000000";
    bg = "#ffffff";
  }
  let logo: Buffer | null = null;
  if (wantLogo && restaurant.logoUploadId) {
    const [up] = await db.select().from(uploads).where(eq(uploads.id, restaurant.logoUploadId)).limit(1);
    const file = up ? await storage().get(up.storageKey) : null;
    if (file) logo = await sharp(file.data).resize(400, 400, { fit: "contain", background: bg }).png().toBuffer();
  }
  const accent = toRgb(fg);

  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.setTitle(`QR ${restaurant.name}`);
  pdf.setCreator("Bonna");

  const cellW = (A4.w - PAD * 2) / COLS;
  const cellH = (A4.h - PAD * 2) / ROWS;
  const perPage = COLS * ROWS;
  const pageCount = Math.max(1, Math.ceil(tables.length / perPage));
  const pages = Array.from({ length: pageCount }, () => pdf.addPage([A4.w, A4.h]));

  if (tables.length === 0) {
    pages[0].drawText("No active tables.", { x: PAD, y: A4.h - PAD - 20, size: 14, font: regular });
  }

  for (let i = 0; i < tables.length; i++) {
    const t = tables[i];
    const page = pages[Math.floor(i / perPage)];
    const slot = i % perPage;
    const x = PAD + (slot % COLS) * cellW;
    const y = A4.h - PAD - (Math.floor(slot / COLS) + 1) * cellH;

    page.drawRectangle({ x: x + 6, y: y + 6, width: cellW - 12, height: cellH - 12, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.8 });
    page.drawText(restaurant.name, { x: x + 16, y: y + cellH - 30, size: 11, font: regular, color: rgb(0.35, 0.35, 0.35), maxWidth: cellW - 32 });
    page.drawText(t.label, { x: x + 16, y: y + cellH - 78, size: 34, font: bold, color: accent, maxWidth: cellW - 32 });
    if (t.area) page.drawText(t.area, { x: x + 16, y: y + cellH - 98, size: 11, font: regular, color: rgb(0.4, 0.4, 0.4), maxWidth: cellW - 32 });

    const png = await qrPng(`${appUrl()}/m/${restaurant.slug}?t=${t.token}`, { fg, bg, style, logo, margin: 4 }, 600);
    const img = await pdf.embedPng(png);
    const size = Math.min(cellW - 60, cellH - 150);
    page.drawImage(img, { x: x + (cellW - size) / 2, y: y + 24, width: size, height: size });
  }

  return new Response(Buffer.from(await pdf.save()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="tables-${restaurant.slug}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
