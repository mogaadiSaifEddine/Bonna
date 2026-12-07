import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { validatePackPrice } from "@/lib/pricing";
import { listPacks } from "@/server/catalogue";

export const metadata = { title: "Packs" };

export default async function AdminPacksPage({ params }: PageProps<"/[locale]/admin/packs">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("catalogueAdmin");
  const loc = await getLocale();
  const rows = await listPacks({ includeInactive: true });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("packs")}</h1>
        <Button asChild><Link href="/admin/packs/nouveau">{t("newPack")}</Link></Button>
      </div>
      <ul className="divide-y rounded-xl border">
        {rows.map((p) => {
          const check = validatePackPrice(p.priceMillimes, p.componentsValueMillimes);
          return (
            <li key={p.id}>
              <Link href={`/admin/packs/${p.id}`} className="flex flex-wrap items-center gap-3 p-3 hover:bg-muted/50">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{lt(p.name, loc)}</div>
                  <div className="text-xs text-muted-foreground">{t("itemsCount", { count: p.items.length })} · {t("componentsValue")} {money(p.componentsValueMillimes)}</div>
                </div>
                <span className="font-semibold tabular-nums">{money(p.priceMillimes)}</span>
                {check.ok ? <Badge variant="secondary">−{money(check.savingsMillimes)}</Badge> : <Badge variant="destructive">{t("priceTooHigh")}</Badge>}
                {!p.active ? <Badge variant="outline">{t("inactive")}</Badge> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
