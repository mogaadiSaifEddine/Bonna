import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, localePath, pageMetadata } from "@/lib/seo";
import { publicFileUrl } from "@/lib/storage";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { routing } from "@/i18n/routing";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { getPackBySlug, listPacks } from "@/server/catalogue";
import { AddPackButton } from "./add-pack-button";

export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const packs = await listPacks();
    return routing.locales.flatMap((locale) => packs.map((p) => ({ locale, slug: p.slug })));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps<"/[locale]/packs/[slug]">) {
  const { locale, slug } = await params;
  const p = await getPackBySlug(slug);
  return p
    ? pageMetadata({
        path: `/packs/${slug}`,
        locale,
        title: lt(p.name, locale),
        description: lt(p.description, locale) || undefined,
        image: p.imageUploadId ? publicFileUrl(p.imageUploadId) : undefined,
      })
    : {};
}

export default async function PackPage({ params }: PageProps<"/[locale]/packs/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as "fr");
  const pack = await getPackBySlug(slug);
  if (!pack) notFound();
  const t = await getTranslations("catalogue");
  const planNames: Record<string, string> = { basic: "Basic", standard: "Standard", premium: "Premium" };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: lt(pack.name, locale),
          description: lt(pack.description, locale) || undefined,
          image: pack.imageUploadId ? [absoluteUrl(publicFileUrl(pack.imageUploadId))] : undefined,
          brand: { "@type": "Brand", name: "Bonna" },
          offers: { "@type": "Offer", priceCurrency: "TND", price: (pack.priceMillimes / 1000).toFixed(3), availability: "https://schema.org/InStock", url: absoluteUrl(localePath(`/packs/${slug}`, locale)) },
        }}
      />
      <h1 className="text-3xl font-bold">{lt(pack.name, locale)}</h1>
      <p className="mt-3 text-muted-foreground">{lt(pack.description, locale)}</p>
      <section className="mt-6 rounded-xl border p-5">
        <h2 className="font-semibold">{t("packIncludes")}</h2>
        <ul className="mt-3 space-y-2">
          {pack.items.map((it) => (
            <li key={it.id} className="flex justify-between gap-3 text-sm">
              <span>
                <span className="font-medium tabular-nums">{it.quantity} ×</span> {lt(it.product.name, locale)}
              </span>
            </li>
          ))}
          {pack.menuPlan && pack.menuMonths && (
            <li className="text-sm">{t("menuMonths", { months: pack.menuMonths, plan: planNames[pack.menuPlan] })}</li>
          )}
        </ul>
      </section>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <span className="text-3xl font-bold tabular-nums">{money(pack.priceMillimes)}</span>
        {pack.componentsValueMillimes > pack.priceMillimes && (
          <>
            <span className="text-muted-foreground line-through tabular-nums">{money(pack.componentsValueMillimes)}</span>
            <Badge className="bg-amber-100 text-amber-900">
              {t("packSave", { amount: money(pack.componentsValueMillimes - pack.priceMillimes) })}
            </Badge>
          </>
        )}
      </div>
      <AddPackButton packId={pack.id} slug={pack.slug} />
    </div>
  );
}
