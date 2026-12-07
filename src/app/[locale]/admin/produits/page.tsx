import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { fromPrice, listProducts } from "@/server/catalogue";

export const metadata = { title: "Produits" };

export default async function AdminProductsPage({ params }: PageProps<"/[locale]/admin/produits">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("catalogueAdmin");
  const loc = await getLocale();
  const rows = await listProducts({ includeInactive: true });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("products")}</h1>
        <Button asChild><Link href="/admin/produits/nouveau">{t("newProduct")}</Link></Button>
      </div>
      <ul className="divide-y rounded-xl border">
        {rows.map((p) => {
          const from = fromPrice(p);
          return (
            <li key={p.id}>
              <Link href={`/admin/produits/${p.id}`} className="flex items-center gap-3 p-3 hover:bg-muted/50">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{lt(p.name, loc)}</div>
                  <div className="text-xs text-muted-foreground">{t(`categories.${p.category}`)} · {t("tiersCount", { count: p.tiers.length })} · {t("optionsCount", { count: p.options.length })}</div>
                </div>
                {from != null ? <span className="text-sm tabular-nums">{t("from", { price: money(from) })}</span> : null}
                {!p.active ? <Badge variant="outline">{t("inactive")}</Badge> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
