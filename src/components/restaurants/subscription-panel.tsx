"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MENU_PLANS, type BillingCycle, type MenuPlan } from "@/lib/menu-plans";
import { formatTND, money, parseTND } from "@/lib/money";
import { cancelSubscription, renewSubscription } from "@/server/actions/subscriptions";
import { useAction } from "@/components/ui/use-action";

export function RenewForm({ restaurantId, current, prices, compact }: {
  restaurantId: string;
  current: { plan: MenuPlan; billingCycle: BillingCycle } | null;
  prices: Record<MenuPlan, Record<BillingCycle, number>>;
  compact?: boolean;
}) {
  const t = useTranslations("subscriptions");
  const { pending, run } = useAction();
  const [plan, setPlan] = useState<MenuPlan>(current?.plan ?? "standard");
  const [cycle, setCycle] = useState<BillingCycle>(current?.billingCycle ?? "monthly");
  const [periods, setPeriods] = useState(1);
  const suggested = prices[plan][cycle] * periods;
  const [price, setPrice] = useState<string | null>(null);
  const shown = price ?? formatTND(suggested).replace(/\s?DT$/, "");
  const [method, setMethod] = useState("cod");
  const [reference, setReference] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        let priceMillimes = 0;
        try { priceMillimes = parseTND(shown || "0"); } catch { return; }
        run(() => renewSubscription({ restaurantId, plan, cycle, periods, priceMillimes, paymentMethod: method, reference: reference || undefined }), {
          onOk: () => setPrice(null),
        });
      }}
      className={compact ? "flex flex-wrap items-end gap-2" : "grid gap-3 sm:grid-cols-3"}
    >
      <div className="space-y-1">
        <Label htmlFor={`plan-${restaurantId}`}>{t("plan")}</Label>
        <select id={`plan-${restaurantId}`} value={plan} onChange={(e) => { setPlan(e.target.value as MenuPlan); setPrice(null); }} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          {MENU_PLANS.map((p) => <option key={p} value={p}>{t(`plans.${p}`)}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`cycle-${restaurantId}`}>{t("cycle")}</Label>
        <select id={`cycle-${restaurantId}`} value={cycle} onChange={(e) => { setCycle(e.target.value as BillingCycle); setPrice(null); }} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          <option value="monthly">{t("monthly")}</option>
          <option value="yearly">{t("yearly")}</option>
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`periods-${restaurantId}`}>{t("periods")}</Label>
        <Input id={`periods-${restaurantId}`} type="number" min={1} max={36} value={periods} onChange={(e) => { setPeriods(Math.max(1, Number(e.target.value) || 1)); setPrice(null); }} className="w-24" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`price-${restaurantId}`}>{t("amount")}</Label>
        <Input id={`price-${restaurantId}`} inputMode="decimal" dir="ltr" value={shown} onChange={(e) => setPrice(e.target.value)} className="w-32" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`method-${restaurantId}`}>{t("payment")}</Label>
        <select id={`method-${restaurantId}`} value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          {(["cod", "bank_transfer", "d17", "online", "none"] as const).map((m) => <option key={m} value={m}>{t(`methods.${m}`)}</option>)}
        </select>
      </div>
      {!compact ? (
        <div className="space-y-1">
          <Label htmlFor={`ref-${restaurantId}`}>{t("reference")}</Label>
          <Input id={`ref-${restaurantId}`} value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} />
        </div>
      ) : null}
      <div className={compact ? "" : "sm:col-span-3"}>
        <Button type="submit" size="sm" disabled={pending}>
          {current ? t("renew") : t("start")} · {money(suggested)}
        </Button>
      </div>
    </form>
  );
}

export function CancelSubscriptionButton({ subscriptionId }: { subscriptionId: string }) {
  const t = useTranslations("subscriptions");
  const { pending, run } = useAction();
  const { ask, confirmDialog } = useConfirm();
  return (
    <>
      <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={async () => { if (await ask({ message: t("confirmCancel"), destructive: true })) run(() => cancelSubscription(subscriptionId)); }}>
        {t("cancel")}
      </Button>
      {confirmDialog}
    </>
  );
}
