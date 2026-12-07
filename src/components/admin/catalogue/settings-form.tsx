"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { useAction } from "@/components/restaurants/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MENU_PLANS } from "@/lib/menu-plans";
import type { SettingsShape } from "@/lib/settings-defaults";
import { saveSettings } from "@/server/actions/catalogue";
import { DtInput, fromMillimes, NumberField, toMillimes } from "./fields";

export function SettingsForm({ settings }: { settings: SettingsShape }) {
  const t = useTranslations("settingsAdmin");
  const ts = useTranslations("subscriptions");
  const tc = useTranslations("common");
  const { pending, run } = useAction();
  const [deposit, setDeposit] = useState<number | "">(settings.deposit_percent);
  const [revFee, setRevFee] = useState(fromMillimes(settings.extra_revision_fee_millimes));
  const [bank, setBank] = useState({ ...settings.bank_transfer });
  const [d17, setD17] = useState<string>(settings.d17_phone);
  const [wa, setWa] = useState<string>(settings.whatsapp_number);
  const [plans, setPlans] = useState(
    Object.fromEntries(MENU_PLANS.map((p) => [p, { monthly: fromMillimes(settings.menu_plans[p].monthly), yearly: fromMillimes(settings.menu_plans[p].yearly) }])) as Record<string, { monthly: string; yearly: string }>,
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const fee = toMillimes(revFee);
    const planOut = Object.fromEntries(MENU_PLANS.map((p) => [p, { monthly: toMillimes(plans[p].monthly), yearly: toMillimes(plans[p].yearly) }]));
    if (fee === null || Object.values(planOut).some((x) => x.monthly === null || x.yearly === null)) return void toast.error(t("invalid"));
    run(() => saveSettings({
      deposit_percent: Number(deposit || 0), extra_revision_fee_millimes: fee, bank_transfer: bank, d17_phone: d17.replace(/\D/g, ""),
      whatsapp_number: wa.replace(/\D/g, ""), menu_plans: planOut,
    }));
  };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("orders")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField id="deposit" label={t("deposit")} value={deposit} min={0} max={100} onChange={setDeposit} />
          <DtInput id="rev" label={t("revisionFee")} value={revFee} onChange={setRevFee} />
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("payments")}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {(["bankName", "holder", "rib"] as const).map((k) => (
            <div key={k} className="space-y-1">
              <Label htmlFor={k}>{t(k)}</Label>
              <Input id={k} value={bank[k]} onChange={(e) => setBank({ ...bank, [k]: e.target.value })} dir={k === "rib" ? "ltr" : undefined} />
            </div>
          ))}
          <div className="space-y-1">
            <Label htmlFor="d17">{t("d17")}</Label>
            <Input id="d17" value={d17} onChange={(e) => setD17(e.target.value)} inputMode="tel" dir="ltr" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="wa">{t("whatsapp")}</Label>
            <Input id="wa" value={wa} onChange={(e) => setWa(e.target.value)} inputMode="tel" placeholder="216XXXXXXXX" dir="ltr" />
          </div>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("menuPlans")}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {MENU_PLANS.map((p) => (
            <fieldset key={p} className="space-y-2 rounded-lg border p-3">
              <legend className="px-1 text-sm font-medium">{ts(`plans.${p}`)}</legend>
              <DtInput id={`${p}-m`} label={ts("monthly")} value={plans[p].monthly} onChange={(v) => setPlans({ ...plans, [p]: { ...plans[p], monthly: v } })} />
              <DtInput id={`${p}-y`} label={ts("yearly")} value={plans[p].yearly} onChange={(v) => setPlans({ ...plans, [p]: { ...plans[p], yearly: v } })} />
            </fieldset>
          ))}
        </div>
      </section>
      <Button type="submit" disabled={pending}>{tc("save")}</Button>
    </form>
  );
}
