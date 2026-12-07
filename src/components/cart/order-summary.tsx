"use client";
import { useLocale, useTranslations } from "next-intl";
import type { CartQuote } from "@/server/actions/checkout";
import { money } from "@/lib/money";

function pick(text: Record<string, string | undefined>, locale: string) {
  return text[locale] || text.fr || Object.values(text).find(Boolean) || "";
}

export function OrderSummary({ quote, showDelivery }: { quote: CartQuote; showDelivery: boolean }) {
  const t = useTranslations("cart");
  const locale = useLocale();
  const tt = quote.totals;
  return (
    <div className="space-y-2 text-sm">
      {quote.lines.map((l) => (
        <div key={l.key} className="flex justify-between gap-3">
          <span className={l.ok ? "" : "text-destructive line-through"}>
            {l.quantity} × {pick(l.name, locale)}
          </span>
          <span className="tabular-nums">{money(l.lineTotalMillimes)}</span>
        </div>
      ))}
      <div className="flex justify-between border-t pt-2">
        <span>{t("subtotal")}</span>
        <span className="tabular-nums">{money(tt.subtotalMillimes)}</span>
      </div>
      <div className="flex justify-between">
        <span>{t("delivery")}</span>
        <span className="tabular-nums">{showDelivery ? money(tt.deliveryFeeMillimes) : t("deliveryAtCheckout")}</span>
      </div>
      <div className="flex justify-between text-base font-semibold">
        <span>{t("total")}</span>
        <span className="tabular-nums">{money(tt.totalMillimes)}</span>
      </div>
      {tt.depositMillimes > 0 && (
        <>
          <div className="flex justify-between text-primary">
            <span>{t("deposit", { percent: tt.depositPercent })}</span>
            <span className="tabular-nums">{money(tt.depositMillimes)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>{t("balance")}</span>
            <span className="tabular-nums">{money(tt.balanceMillimes)}</span>
          </div>
        </>
      )}
    </div>
  );
}
