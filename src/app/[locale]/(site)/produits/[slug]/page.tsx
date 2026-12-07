import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductVisual } from "@/components/catalogue/product-visual";
import { routing } from "@/i18n/routing";
import { lt } from "@/lib/i18n-text";
import { JsonLd } from "@/components/seo/json-ld";
import { money } from "@/lib/money";
import { absoluteUrl, localePath, pageMetadata } from "@/lib/seo";
import { publicFileUrl } from "@/lib/storage";
import { fromPrice, getProductBySlug, listProducts } from "@/server/catalogue";
import { ProductConfigurator } from "./product-configurator";

export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const products = await listProducts();
    return routing.locales.flatMap((locale) => products.map((p) => ({ locale, slug: p.slug })));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps<"/[locale]/produits/[slug]">) {
  const { locale, slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return {};
  return pageMetadata({
    path: `/produits/${slug}`,
    locale,
    title: lt(p.name, locale),
    description: lt(p.description, locale) || undefined,
    image: p.imageUploadId ? publicFileUrl(p.imageUploadId) : undefined,
  });
}

export default async function ProductPage({ params }: PageProps<"/[locale]/produits/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as "fr");
  const p = await getProductBySlug(slug);
  if (!p) notFound();
  const t = await getTranslations("catalogue");
  const name = lt(p.name, locale);
  const sortedTiers = [...p.tiers].sort((a, b) => a.minQuantity - b.minQuantity);

  const price = fromPrice(p);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name,
        description: lt(p.description, locale) || undefined,
        image: p.imageUploadId ? [absoluteUrl(publicFileUrl(p.imageUploadId))] : undefined,
        brand: { "@type": "Brand", name: "Bonna" },
        url: absoluteUrl(localePath(`/produits/${slug}`, locale)),
        offers:
          price === null
            ? undefined
            : { "@type": "Offer", priceCurrency: "TND", price: (price / 1000).toFixed(3), availability: "https://schema.org/InStock", url: absoluteUrl(localePath(`/produits/${slug}`, locale)) },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Bonna", item: absoluteUrl(localePath("/", locale)) },
          { "@type": "ListItem", position: 2, name: t("title"), item: absoluteUrl(localePath("/produits", locale)) },
          { "@type": "ListItem", position: 3, name },
        ],
      },
    ],
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-2">
      <JsonLd data={ld} />
      <div className="space-y-4">
        <ProductVisual category={p.category} imageUploadId={p.imageUploadId} alt={name} className="rounded-xl" />
        <div className="rounded-xl border p-4 text-sm">
          <h2 className="font-medium">{t("tiers")}</h2>
          <ul className="mt-2 space-y-1 text-muted-foreground">
            {sortedTiers.map((tier) => (
              <li key={tier.minQuantity}>{t("tierRow", { qty: tier.minQuantity, price: money(tier.unitPriceMillimes) })}</li>
            ))}
          </ul>
          {p.specs?.widthMm && (
            <p className="mt-3">
              {t("specs")}: {p.specs.widthMm} × {p.specs.heightMm} mm {p.specs.bleedMm ? t("bleed", { mm: p.specs.bleedMm }) : null}
            </p>
          )}
          {p.requiresDesign && <p className="mt-1">{t("revisions", { count: p.freeRevisions })}</p>}
        </div>
      </div>
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{t(`categories.${p.category}`)}</div>
        <h1 className="mt-1 text-3xl font-bold">{name}</h1>
        {p.description && <p className="mt-3 text-muted-foreground">{lt(p.description, locale)}</p>}
        <ProductConfigurator
          product={{
            id: p.id,
            slug: p.slug,
            tiers: p.tiers,
            minQuantity: p.minQuantity,
            requiresDesign: p.requiresDesign,
            allowOwnFile: p.allowOwnFile,
            designFeeMillimes: p.designFeeMillimes,
            options: p.options.map((o) => ({
              group: o.group,
              code: o.code,
              priceMode: o.priceMode,
              value: o.value,
              isDefault: o.isDefault,
              label: lt(o.label, locale),
            })),
          }}
          groupLabels={Object.fromEntries(
            [...new Set(p.options.map((o) => o.group))].map((g) => [g, groupLabel(g, locale)]),
          )}
        />
      </div>
    </div>
  );
}

function groupLabel(group: string, locale: string) {
  const labels: Record<string, Record<string, string>> = {
    size: { fr: "Format", ar: "المقاس", en: "Size" },
    paper: { fr: "Papier", ar: "الورق", en: "Paper" },
    finish: { fr: "Finition", ar: "التشطيب", en: "Finish" },
    sides: { fr: "Impression", ar: "الطباعة", en: "Printing" },
    color: { fr: "Couleur", ar: "اللون", en: "Color" },
    shape: { fr: "Forme", ar: "الشكل", en: "Shape" },
  };
  return labels[group]?.[locale] ?? labels[group]?.fr ?? group;
}
