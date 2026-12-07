import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductVisual } from "@/components/catalogue/product-visual";
import { Link } from "@/i18n/navigation";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { pageMetadata } from "@/lib/seo";
import { fromPrice, listProducts } from "@/server/catalogue";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[locale]/produits">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "catalogue" });
  return pageMetadata({ path: "/produits", locale, title: t("title"), description: t("subtitle") });
}

export default async function ProductsPage({ params }: PageProps<"/[locale]/produits">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("catalogue");
  const products = await listProducts();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-4xl font-bold sm:text-5xl">{t("title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("subtitle")}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const price = fromPrice(p);
          const name = lt(p.name, locale);
          return (
            <li key={p.id}>
              <Link href={`/produits/${p.slug}`} className="group block overflow-hidden rounded-2xl border bg-card transition hover:border-primary hover:shadow-lg hover:shadow-primary/10">
                <ProductVisual category={p.category} imageUploadId={p.imageUploadId} alt={name} />
                <div className="p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{t(`categories.${p.category}`)}</div>
                  <h2 className="mt-1 font-semibold group-hover:text-primary">{name}</h2>
                  {price !== null && (
                    <p className="mt-1 text-sm">
                      {t("from", { price: money(price) })} <span className="text-muted-foreground">{t("perUnit")}</span>
                    </p>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
