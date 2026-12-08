import type { MetadataRoute } from "next";
import { listPacks, listProducts } from "@/server/catalogue";
import { listPublishedSlugs } from "@/server/menus";
import { locales } from "@/i18n/routing";
import { LANDING_SLUGS } from "@/lib/landing-content";
import { absoluteUrl, localePath } from "@/lib/seo";

export const revalidate = 3600;

const entry = (path: string, priority: number, changeFrequency: "weekly" | "monthly", lastModified?: Date): MetadataRoute.Sitemap[number] => ({
  url: absoluteUrl(localePath(path, "fr")),
  lastModified,
  changeFrequency,
  priority,
  alternates: { languages: Object.fromEntries(locales.map((l) => [l, absoluteUrl(localePath(path, l))])) },
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const out: MetadataRoute.Sitemap = [entry("/", 1, "weekly"), entry("/produits", 0.9, "weekly"), entry("/packs", 0.8, "weekly"), entry("/tarifs", 0.9, "monthly"), ...LANDING_SLUGS.map((s) => entry(`/solutions/${s}`, 0.9, "monthly"))];
  try {
    const [products, packs, menus] = await Promise.all([listProducts(), listPacks(), listPublishedSlugs()]);
    for (const p of products) out.push(entry(`/produits/${p.slug}`, 0.7, "monthly", p.updatedAt));
    for (const p of packs) out.push(entry(`/packs/${p.slug}`, 0.6, "monthly", p.updatedAt));
    for (const m of menus) out.push({ url: absoluteUrl(`/m/${m.slug}`), changeFrequency: "weekly", priority: 0.4 });
  } catch {
    // no database reachable (build without DB): static pages only
  }
  return out;
}
