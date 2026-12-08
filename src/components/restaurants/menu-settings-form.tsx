"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { menuLocales, type MenuLocale } from "@/i18n/routing";
import { LANGUAGE_NAMES } from "@/lib/menu-i18n";
import { updateMenuSettings } from "@/server/actions/menu";
import { useAction } from "@/components/ui/use-action";

export function MenuSettingsForm({ restaurantId, settings, allowedLanguages, fileUpload, timePrices, canEdit, menuFileUrl }: {
  restaurantId: string;
  settings: { languages: string[]; defaultLanguage: string; lunchStart: string | null; lunchEnd: string | null; dinnerStart: string | null; dinnerEnd: string | null; published: boolean };
  allowedLanguages: readonly MenuLocale[];
  /** Show the PDF / image menu upload (basic plans, or a file is already there). */
  fileUpload: boolean;
  timePrices: boolean;
  canEdit: boolean;
  menuFileUrl: string | null;
}) {
  const t = useTranslations("menuEditor");
  const tc = useTranslations("common");
  const { pending, run } = useAction();
  const [langs, setLangs] = useState<string[]>(settings.languages);
  const allowed = new Set<string>(allowedLanguages);

  return (
    <form action={(fd) => run(() => updateMenuSettings(fd))} className="space-y-5 rounded-xl border p-4">
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <fieldset disabled={!canEdit || pending} className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium">{t("languages")}</p>
          <div className="flex flex-wrap gap-3">
            {menuLocales.map((l) => (
              <label key={l} className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${allowed.has(l) ? "" : "opacity-50"}`}>
                <input
                  type="checkbox"
                  name="languages"
                  value={l}
                  checked={langs.includes(l)}
                  disabled={!allowed.has(l) && !langs.includes(l)}
                  onChange={(e) => setLangs((cur) => (e.target.checked ? [...cur, l] : cur.filter((x) => x !== l)))}
                />
                {LANGUAGE_NAMES[l]}
              </label>
            ))}
          </div>
          {allowed.size < menuLocales.length ? <p className="mt-1 text-xs text-muted-foreground">{t("languagesPlan")}</p> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="defaultLanguage">{t("defaultLanguage")}</Label>
            <select id="defaultLanguage" name="defaultLanguage" defaultValue={settings.defaultLanguage} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
              {langs.map((l) => (
                <option key={l} value={l}>{LANGUAGE_NAMES[l as MenuLocale]}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 self-end text-sm">
            <input type="checkbox" name="published" defaultChecked={settings.published} /> {t("published")}
          </label>
        </div>
        {timePrices ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(["lunchStart", "lunchEnd", "dinnerStart", "dinnerEnd"] as const).map((k) => (
              <div key={k} className="space-y-1.5">
                <Label htmlFor={k}>{t(k)}</Label>
                <Input id={k} name={k} type="time" defaultValue={settings[k] ?? ""} />
              </div>
            ))}
          </div>
        ) : null}
        {fileUpload ? (
          <div className="space-y-1.5">
            <Label htmlFor="menuFile">{t("menuFile")}</Label>
            <p className="text-xs text-muted-foreground">{t("menuFileHint")}</p>
            {menuFileUrl ? (
              <div className="flex items-center gap-3 text-sm">
                <a href={menuFileUrl} target="_blank" rel="noopener" className="underline">{t("currentFile")}</a>
                <label className="flex items-center gap-1"><input type="checkbox" name="removeMenuFile" /> {t("removeFile")}</label>
              </div>
            ) : null}
            <Input id="menuFile" name="menuFile" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" />
          </div>
        ) : null}
      </fieldset>
      {canEdit ? <Button type="submit" size="sm" disabled={pending}>{tc("save")}</Button> : null}
    </form>
  );
}
