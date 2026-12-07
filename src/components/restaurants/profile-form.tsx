"use client";
/* eslint-disable @next/next/no-img-element */
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GOVERNORATES } from "@/lib/data/governorates";
import { LANGUAGE_NAMES } from "@/lib/menu-i18n";
import type { MenuLocale } from "@/i18n/routing";
import { updateRestaurantProfile } from "@/server/actions/menu";
import { useAction } from "./use-action";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type ProfileData = {
  id: string;
  slug: string;
  name: string;
  tagline: Partial<Record<string, string>> | null;
  primaryColor: string;
  accentColor: string;
  logoUrl: string | null;
  coverUrl: string | null;
  address: string | null;
  city: string | null;
  governorate: string | null;
  phone: string | null;
  whatsapp: string | null;
  wifiSsid: string | null;
  wifiPassword: string | null;
  wifiSecurity: string | null;
  socials: Record<string, string | undefined> | null;
  googlePlaceId: string | null;
  openingHours: Record<string, { open: string; close: string }[]> | null;
};

function Field({ label, name, hint, ...props }: { label: string; name: string; hint?: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ProfileForm({ data, languages, canEdit, staff, locale }: {
  data: ProfileData; languages: MenuLocale[]; canEdit: boolean; staff: boolean; locale: string;
}) {
  const t = useTranslations("restaurants");
  const tc = useTranslations("common");
  const { pending, run } = useAction();
  const hours = (d: string) => (data.openingHours?.[d] ?? []).map((h) => `${h.open}-${h.close}`).join(", ");

  return (
    <form
      action={(fd) => run(() => updateRestaurantProfile(fd))}
      className="space-y-8"
    >
      <input type="hidden" name="restaurantId" value={data.id} />
      <fieldset disabled={!canEdit || pending} className="space-y-8">
        <section className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">{t("identity")}</h2>
          <Field label={t("name")} name="name" defaultValue={data.name} required minLength={2} maxLength={80} />
          {staff ? (
            <Field label={t("slug")} name="slug" defaultValue={data.slug} hint={t("slugHint")} pattern="[a-z0-9-]{3,48}" />
          ) : null}
          {languages.map((l) => (
            <Field key={l} label={`${t("tagline")} (${LANGUAGE_NAMES[l]})`} name={`tagline.${l}`} defaultValue={data.tagline?.[l] ?? ""} maxLength={140} dir={l === "ar" ? "rtl" : "ltr"} />
          ))}
          <div className="flex gap-6">
            <div className="space-y-1.5">
              <Label htmlFor="primaryColor">{t("primaryColor")}</Label>
              <input id="primaryColor" name="primaryColor" type="color" defaultValue={data.primaryColor} className="block h-10 w-16 rounded border" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="accentColor">{t("accentColor")}</Label>
              <input id="accentColor" name="accentColor" type="color" defaultValue={data.accentColor} className="block h-10 w-16 rounded border" />
            </div>
          </div>
          <div className="space-y-2 sm:col-span-2 sm:grid sm:grid-cols-2 sm:gap-4 sm:space-y-0">
            {(["logo", "cover"] as const).map((k) => {
              const url = k === "logo" ? data.logoUrl : data.coverUrl;
              return (
                <div key={k} className="space-y-1.5">
                  <Label htmlFor={k}>{t(k)}</Label>
                  {url ? <img src={url} alt="" className={k === "logo" ? "size-16 rounded-full border object-cover" : "h-20 w-full rounded border object-cover"} /> : null}
                  <Input id={k} name={k} type="file" accept="image/png,image/jpeg,image/webp" />
                  {url ? (
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name={k === "logo" ? "removeLogo" : "removeCover"} /> {t("remove")}
                    </label>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">{t("contact")}</h2>
          <Field label={t("address")} name="address" defaultValue={data.address ?? ""} maxLength={200} />
          <Field label={t("city")} name="city" defaultValue={data.city ?? ""} maxLength={80} />
          <div className="space-y-1.5">
            <Label htmlFor="governorate">{t("governorate")}</Label>
            <select id="governorate" name="governorate" defaultValue={data.governorate ?? ""} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
              <option value="">—</option>
              {GOVERNORATES.map((g) => (
                <option key={g.code} value={g.code}>{g[locale as "fr"] ?? g.fr}</option>
              ))}
            </select>
          </div>
          <Field label={t("phone")} name="phone" defaultValue={data.phone ?? ""} inputMode="tel" dir="ltr" />
          <Field label={t("whatsapp")} name="whatsapp" defaultValue={data.whatsapp ?? ""} inputMode="tel" dir="ltr" />
          {(["instagram", "facebook", "tiktok", "website"] as const).map((s) => (
            <Field key={s} label={t(`socials.${s}`)} name={s} type="url" placeholder="https://" defaultValue={data.socials?.[s] ?? ""} dir="ltr" />
          ))}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h2 className="text-lg font-semibold">{t("hours")}</h2>
            <p className="text-sm text-muted-foreground">{t("hoursHint")}</p>
          </div>
          {DAYS.map((d) => (
            <Field key={d} label={t(`days.${d}`)} name={`hours.${d}`} defaultValue={hours(d)} placeholder="08:00-15:00, 18:00-23:00" dir="ltr" />
          ))}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">{t("wifi")}</h2>
          <Field label={t("wifiSsid")} name="wifiSsid" defaultValue={data.wifiSsid ?? ""} maxLength={64} dir="ltr" />
          <Field label={t("wifiPassword")} name="wifiPassword" defaultValue={data.wifiPassword ?? ""} maxLength={64} dir="ltr" />
          <div className="space-y-1.5">
            <Label htmlFor="wifiSecurity">{t("wifiSecurity")}</Label>
            <select id="wifiSecurity" name="wifiSecurity" defaultValue={data.wifiSecurity ?? "WPA"} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
              <option value="WPA">WPA/WPA2</option>
              <option value="WEP">WEP</option>
              <option value="nopass">{t("wifiOpen")}</option>
            </select>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t("google")}</h2>
          <Field label={t("placeId")} name="googlePlaceId" defaultValue={data.googlePlaceId ?? ""} hint={t("placeIdHint")} dir="ltr" />
          <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">{t("reviewCompliance")}</p>
        </section>
      </fieldset>
      {canEdit ? (
        <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur">
          <Button type="submit" disabled={pending}>{pending ? tc("loading") : tc("save")}</Button>
        </div>
      ) : null}
    </form>
  );
}
