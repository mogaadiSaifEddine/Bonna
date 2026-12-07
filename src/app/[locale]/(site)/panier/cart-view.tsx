"use client";
import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { OrderSummary } from "@/components/cart/order-summary";
import { useQuote } from "@/components/cart/use-quote";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { cart, useCart } from "@/lib/cart/store";
import { lineKey } from "@/lib/cart/types";
import { money } from "@/lib/money";

export function CartView() {
  const t = useTranslations();
  const locale = useLocale();
  const lines = useCart();
  const { quote } = useQuote(lines);

  if (lines.length === 0) {
    return (
      <div className="mt-8 rounded-xl border p-8 text-center">
        <p className="text-muted-foreground">{t("cart.empty")}</p>
        <Button asChild className="mt-4">
          <Link href="/produits">{t("cart.browse")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <ul className="divide-y rounded-xl border">
        {lines.map((line) => {
          const key = lineKey(line);
          const q = quote?.lines.find((l) => l.key === key);
          const name = q ? q.name[locale] || q.name.fr : line.slug;
          return (
            <li key={key} className="flex gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="font-medium">
                  {line.kind === "pack" && <span className="me-1 text-xs uppercase text-primary">{t("cart.pack")}</span>}
                  {name ?? <Skeleton className="h-4 w-40" />}
                </div>
                {q && q.optionsSnapshot.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    {q.optionsSnapshot.map((o) => o.label[locale] || o.label.fr).join(" · ")}
                  </div>
                )}
                {line.kind === "product" && (
                  <div className="text-xs text-muted-foreground">
                    {line.designMode === "we_design" ? t("catalogue.weDesign") : t("catalogue.ownFile")}
                    {q && q.designFeeMillimes > 0 && ` · ${t("cart.designFeeIncluded", { fee: money(q.designFeeMillimes) })}`}
                  </div>
                )}
                {q && !q.ok && <p className="mt-1 text-xs text-destructive">{t(`cart.errors.${["unavailable", "own_file_not_allowed", "below_minimum", "invalid_quantity"].includes(q.error ?? "") ? q.error : "invalid"}` as "cart.errors.invalid")}</p>}
                <div className="mt-2 flex items-center gap-2">
                  <label className="sr-only" htmlFor={`q-${key}`}>{t("catalogue.quantity")}</label>
                  <input
                    id={`q-${key}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={line.quantity}
                    onChange={(e) => {
                      const n = Math.floor(Number(e.target.value));
                      if (n > 0) cart.setQuantity(key, n);
                    }}
                    className="h-8 w-24 rounded-md border px-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-col items-end justify-between">
                <span className="font-medium tabular-nums">{q ? money(q.lineTotalMillimes) : "…"}</span>
                <Button variant="ghost" size="icon" aria-label={t("cart.remove")} onClick={() => cart.remove(key)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="rounded-xl border p-4">
        {quote ? <OrderSummary quote={quote} showDelivery={false} /> : <Skeleton className="h-24 w-full" />}
      </div>
      <Button asChild size="lg" className="w-full" disabled={!quote?.ok}>
        <Link href="/commande" aria-disabled={!quote?.ok} className={!quote?.ok ? "pointer-events-none opacity-50" : ""}>
          {t("cart.checkout")}
        </Link>
      </Button>
    </div>
  );
}
