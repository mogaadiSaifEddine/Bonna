import { getTranslations } from "next-intl/server";
import { boardScope, isBoardPath, localeOfPath } from "@/lib/push";

/**
 * Web app manifest for one restaurant's orders board (installable "Commandes" app).
 * Linked only from the board pages; holds no restaurant data, so no auth is needed
 * (browsers fetch manifests without cookies).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/restaurants/[id]/board-manifest">) {
  const { id } = await ctx.params;
  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!isBoardPath(path, id)) return new Response("Not found", { status: 404 });
  const locale = localeOfPath(path);
  const t = await getTranslations({ locale, namespace: "orderAlerts" });
  const manifest = {
    id: path,
    name: t("manifest.name"),
    short_name: t("manifest.shortName"),
    description: t("manifest.description"),
    lang: locale,
    dir: locale === "ar" ? "rtl" : "ltr",
    start_url: path,
    scope: boardScope(path),
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1d4ed8",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
