import { eq } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { db } from "@/db";
import { restaurants, uploads } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { QR_STYLES, qrColorsOk, wifiPayload } from "@/lib/links";
import { qrPdf, qrPng, qrSvg } from "@/lib/qr";
import { rateLimit } from "@/lib/rate-limit";
import { storage } from "@/lib/storage";
import { linkViewAccess, shortUrl } from "@/server/links";

const hex = z.string().regex(/^#?[0-9a-fA-F]{6}$/).transform((s) => (s.startsWith("#") ? s : `#${s}`).toLowerCase());
const bool = z.enum(["0", "1"]).transform((v) => v === "1");
const query = z.object({
  format: z.enum(["svg", "png", "pdf"]).default("svg"),
  fg: hex.default("#000000"),
  bg: hex.default("#ffffff"),
  logo: bool.default(false),
  style: z.enum(QR_STYLES).default("square"),
  px: z.coerce.number().int().min(128).max(4096).default(1024),
  size: z.coerce.number().min(15).max(300).default(50), // mm
  bleed: z.coerce.number().min(0).max(10).default(3), // mm
  marks: bool.default(true),
  /** "wifi": encode the Wi-Fi join payload directly (no tracking, works offline). */
  content: z.enum(["link", "wifi"]).default("link"),
  download: bool.default(false),
});

/** QR code for a short link (staff, or the restaurant owner). */
export async function GET(request: Request, ctx: RouteContext<"/api/qr/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const access = await linkViewAccess(user, id);
  if (!access) return new Response("Not found", { status: 404 });
  if (!(await rateLimit("qr", user.id, 120, 60)).ok) return new Response("Too many requests", { status: 429 });

  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues.map((i) => i.path.join(".")) }, { status: 400 });
  const q = parsed.data;
  if (!qrColorsOk(q.fg, q.bg)) return Response.json({ error: "contrast" }, { status: 400 });

  const [r] = access.restaurantId ? await db.select().from(restaurants).where(eq(restaurants.id, access.restaurantId)).limit(1) : [];
  let text = shortUrl(access.link.code);
  if (q.content === "wifi") {
    if (!r?.wifiSsid) return Response.json({ error: "no_wifi" }, { status: 400 });
    text = wifiPayload(r.wifiSsid, r.wifiPassword, r.wifiSecurity);
  }

  let logo: Buffer | null = null;
  if (q.logo && r?.logoUploadId) {
    const [up] = await db.select().from(uploads).where(eq(uploads.id, r.logoUploadId)).limit(1);
    const file = up ? await storage().get(up.storageKey) : null;
    if (file) logo = await sharp(file.data).resize(400, 400, { fit: "contain", background: q.bg }).png().toBuffer();
  }

  const opts = { fg: q.fg, bg: q.bg, logo, style: q.style };
  const name = `qr-${access.link.code}${q.content === "wifi" ? "-wifi" : ""}`;
  const headers = (type: string, ext: string) => ({
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "Content-Disposition": `${q.download ? "attachment" : "inline"}; filename="${name}.${ext}"`,
    "X-Content-Type-Options": "nosniff",
  });
  switch (q.format) {
    case "svg":
      return new Response(qrSvg(text, opts), { headers: { ...headers("image/svg+xml", "svg"), "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'" } });
    case "png":
      return new Response(new Uint8Array(await qrPng(text, opts, q.px)), { headers: headers("image/png", "png") });
    case "pdf":
      return new Response(new Uint8Array(await qrPdf(text, opts, { sizeMm: q.size, bleedMm: q.bleed, cropMarks: q.marks })), { headers: headers("application/pdf", "pdf") });
  }
}
