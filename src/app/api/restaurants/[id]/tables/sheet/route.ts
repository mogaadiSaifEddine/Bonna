import { eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import { restaurants } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { appUrl } from "@/lib/env";
import { qrPng } from "@/lib/qr";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { restaurantEditAccess } from "@/server/menus";
import { listTables } from "@/server/menu-orders";

const A4 = { w: 595.28, h: 841.89 };
const COLS = 2;
const ROWS = 3;
const PAD = 28;

/** A4 sheet: one card per active table with a QR to the menu (table token) and the table label. */
export async function GET(_request: Request, ctx: RouteContext<"/api/restaurants/[id]/tables/sheet">) {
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
    page.drawText(t.label, { x: x + 16, y: y + cellH - 78, size: 34, font: bold, maxWidth: cellW - 32 });
    if (t.area) page.drawText(t.area, { x: x + 16, y: y + cellH - 98, size: 11, font: regular, color: rgb(0.4, 0.4, 0.4), maxWidth: cellW - 32 });

    const png = await qrPng(`${appUrl()}/m/${restaurant.slug}?t=${t.token}`, { fg: "#000000", bg: "#ffffff", margin: 4 }, 600);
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
