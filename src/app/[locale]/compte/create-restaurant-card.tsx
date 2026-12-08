"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAction } from "@/components/ui/use-action";
import { useRouter } from "@/i18n/navigation";
import { createMyRestaurant } from "@/server/actions/subscriptions";

/** Self-serve restaurant creation on /compte (the first one starts the free trial). */
export function CreateRestaurantCard({ trialAvailable, trialDays }: { trialAvailable: boolean; trialDays: number }) {
  const t = useTranslations("selfServe");
  const tr = useTranslations("restaurants");
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <section aria-labelledby="create-restaurant" className="space-y-4 rounded-xl border p-4">
      <div>
        <h2 id="create-restaurant" className="font-semibold">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {trialAvailable ? t("trialText", { days: trialDays }) : t("noTrialText")}
        </p>
      </div>
      <form
        action={(fd) =>
          run(() => createMyRestaurant({ name: fd.get("name"), slug: fd.get("slug") || undefined }), {
            okMessage: trialAvailable ? t("createdTrial", { days: trialDays }) : t("created"),
            onOk: (res) => { if (res.id) router.push(`/compte/restaurants/${res.id}`); },
          })
        }
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <div className="space-y-1.5">
          <Label htmlFor="new-restaurant-name">{tr("name")}</Label>
          <Input id="new-restaurant-name" name="name" required minLength={2} maxLength={80} autoComplete="organization" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-restaurant-slug">{tr("slug")}</Label>
          <Input id="new-restaurant-slug" name="slug" maxLength={48} dir="ltr" placeholder={tr("slugAuto")} />
        </div>
        <Button type="submit" disabled={pending}>{trialAvailable ? t("submitTrial") : t("submit")}</Button>
      </form>
    </section>
  );
}
