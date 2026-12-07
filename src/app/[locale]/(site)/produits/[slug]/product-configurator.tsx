"use client";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { cart } from "@/lib/cart/store";
import { money } from "@/lib/money";
import { defaultSelection, minimumQuantity, priceLine, PricingError, type DesignMode, type PricedOption, type PriceTier } from "@/lib/pricing";
import { cn } from "@/lib/utils";

type Props = {
  product: {
    id: string;
    slug: string;
    tiers: PriceTier[];
    minQuantity: number;
    requiresDesign: boolean;
    allowOwnFile: boolean;
    designFeeMillimes: number;
    options: (PricedOption & { label: string })[];
  };
  groupLabels: Record<string, string>;
};

export function ProductConfigurator({ product, groupLabels }: Props) {
  const t = useTranslations("catalogue");
  const router = useRouter();
  const min = minimumQuantity(product.tiers, product.minQuantity);
  const step = min >= 50 ? 50 : 1;
  const [selection, setSelection] = useState(() => defaultSelection(product.options));
  const [quantity, setQuantity] = useState(min);
  const [designMode, setDesignMode] = useState<DesignMode>("we_design");

  const groups = useMemo(() => [...new Set(product.options.map((o) => o.group))], [product.options]);
  const quote = useMemo(() => {
    try {
      return priceLine({
        tiers: product.tiers,
        options: product.options,
        selection,
        quantity,
        productMinQuantity: product.minQuantity,
        designMode: product.requiresDesign ? designMode : null,
        designFeeMillimes: product.designFeeMillimes,
      });
    } catch (e) {
      if (e instanceof PricingError) return null;
      throw e;
    }
  }, [product, selection, quantity, designMode]);

  const add = (goToCart: boolean) => {
    if (!quote) return;
    cart.add({ kind: "product", productId: product.id, slug: product.slug, options: selection, quantity, designMode });
    toast.success(t("added"));
    if (goToCart) router.push("/panier");
  };

  return (
    <div className="mt-6 space-y-6">
      {groups.map((group) => (
        <fieldset key={group}>
          <legend className="mb-2 text-sm font-medium">{groupLabels[group] ?? group}</legend>
          <div className="flex flex-wrap gap-2">
            {product.options
              .filter((o) => o.group === group)
              .map((o) => {
                const active = selection[group] === o.code;
                return (
                  <button
                    key={o.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelection((s) => ({ ...s, [group]: o.code }))}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm transition-colors",
                      active ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted",
                    )}
                  >
                    {o.label}
                    {o.priceMode !== "multiplier" && o.value > 0 && (
                      <span className="ms-1 text-xs text-muted-foreground">+{money(o.value)}</span>
                    )}
                  </button>
                );
              })}
          </div>
        </fieldset>
      ))}

      <div>
        <Label htmlFor="qty" className="mb-2 block">
          {t("quantity")} <span className="text-xs text-muted-foreground">({t("minQuantity", { min })})</span>
        </Label>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label="-" onClick={() => setQuantity((q) => Math.max(min, q - step))}>
            <Minus className="size-4" />
          </Button>
          <Input
            id="qty"
            type="number"
            inputMode="numeric"
            min={min}
            step={step}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
            className="w-28 text-center"
          />
          <Button type="button" variant="outline" size="icon" aria-label="+" onClick={() => setQuantity((q) => q + step)}>
            <Plus className="size-4" />
          </Button>
        </div>
      </div>

      {product.requiresDesign && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t("designMode")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["we_design", "own_file"] as const)
              .filter((m) => m === "we_design" || product.allowOwnFile)
              .map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={designMode === m}
                  onClick={() => setDesignMode(m)}
                  className={cn(
                    "rounded-lg border p-3 text-start text-sm transition-colors",
                    designMode === m ? "border-primary bg-primary/10" : "hover:bg-muted",
                  )}
                >
                  <div className="font-medium">
                    {m === "we_design" ? t("weDesign") : t("ownFile")}
                    {m === "we_design" && product.designFeeMillimes > 0 && (
                      <span className="ms-1 text-xs text-muted-foreground">+{money(product.designFeeMillimes)}</span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{m === "we_design" ? t("weDesignHint") : t("ownFileHint")}</div>
                </button>
              ))}
          </div>
        </fieldset>
      )}

      <div className="rounded-xl bg-muted/60 p-4" aria-live="polite">
        {quote ? (
          <>
            <div className="flex justify-between text-sm">
              <span>{t("unitPrice")}</span>
              <span className="tabular-nums">{money(quote.unitPriceMillimes)}</span>
            </div>
            {quote.designFeeMillimes > 0 && (
              <div className="flex justify-between text-sm">
                <span>{t("designFee")}</span>
                <span className="tabular-nums">{money(quote.designFeeMillimes)}</span>
              </div>
            )}
            <div className="mt-2 flex justify-between text-lg font-semibold">
              <span>{t("total")}</span>
              <span className="tabular-nums">{money(quote.lineTotalMillimes)}</span>
            </div>
          </>
        ) : (
          <p className="text-sm text-destructive">{t("minQuantity", { min })}</p>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="flex-1" disabled={!quote} onClick={() => add(true)}>
          {t("addToCart")}
        </Button>
      </div>
    </div>
  );
}
