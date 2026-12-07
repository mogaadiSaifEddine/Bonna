import { pageMetadata } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { listPacks } from "@/server/catalogue";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[locale]/packs">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "catalogue" });
  return pageMetadata({ path: "/packs", locale, title: t("packsTitle"), description: t("packsSubtitle") });
}

export default async function PacksPage({ params }: PageProps<"/[locale]/packs">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("catalogue");
  const packs = await listPacks();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-4xl font-bold sm:text-5xl">{t("packsTitle")}</h1>
      <p className="mt-2 text-muted-foreground">{t("packsSubtitle")}</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {packs.map((p) => (
          <li key={p.id}>
            <Link href={`/packs/${p.slug}`} className="block rounded-2xl border bg-card p-5 transition hover:border-primary hover:shadow-lg hover:shadow-primary/10">
              <h2 className="text-xl font-semibold">{lt(p.name, locale)}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{lt(p.description, locale)}</p>
              <div className="mt-4 flex flex-wrap items-baseline gap-3">
                <span className="text-2xl font-bold tabular-nums">{money(p.priceMillimes)}</span>
                {p.componentsValueMillimes > p.priceMillimes && (
                  <>
                    <span className="text-sm text-muted-foreground line-through tabular-nums">{money(p.componentsValueMillimes)}</span>
                    <Badge className="bg-amber-100 text-amber-900">{t("packSave", { amount: money(p.componentsValueMillimes - p.priceMillimes) })}</Badge>
                  </>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
