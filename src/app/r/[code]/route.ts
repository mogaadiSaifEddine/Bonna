import { after, NextResponse } from "next/server";
import { db } from "@/db";
import { linkScans } from "@/db/schema";
import { hashIp, ipFrom, rateLimit } from "@/lib/rate-limit";
import { parseUserAgent } from "@/lib/user-agent";
import { getLinkByCode } from "@/server/links";

export const dynamic = "force-dynamic";

const page = (title: string, status: number) =>
  new Response(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
      `<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;text-align:center;color:#1c1917">` +
      `<main><h1 style="font-size:1.25rem">${title}</h1><p>Bonna</p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

/**
 * Dynamic short link behind every QR code / NFC tag: 302 to the current target.
 * Logs an anonymous scan (device class, OS, browser, country; never the IP).
 */
export async function GET(request: Request, ctx: RouteContext<"/r/[code]">) {
  const { code } = await ctx.params;
  if (!/^[a-z0-9-]{3,40}$/i.test(code)) return page("Lien introuvable", 404);

  const ipKey = hashIp(ipFrom(request.headers));
  const [link, limit] = await Promise.all([getLinkByCode(code), rateLimit("scan", ipKey, 60, 60)]);
  if (!link) return page("Lien introuvable", 404);
  if (!link.active) return page("Ce lien n'est plus actif", 410);
  if (!limit.ok) return page("Trop de requêtes, réessayez dans une minute.", 429);

  const ua = parseUserAgent(request.headers.get("user-agent"));
  if (ua.device !== "bot") {
    const country = request.headers.get("x-vercel-ip-country")?.slice(0, 2).toUpperCase() ?? null;
    after(() =>
      db
        .insert(linkScans)
        .values({ linkId: link.id, device: ua.device, os: ua.os, browser: ua.browser, country })
        .then(() => undefined, (e) => console.error("[scan]", e)),
    );
  }

  const res = NextResponse.redirect(link.targetUrl, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("X-Robots-Tag", "noindex");
  return res;
}
