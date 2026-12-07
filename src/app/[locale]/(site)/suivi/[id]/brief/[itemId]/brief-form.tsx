"use client";
import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-dynamic";
import { saveBrief } from "@/server/actions/design";

const STYLES = ["modern", "traditional", "minimal", "luxury", "fun"] as const;

type Initial = {
  businessName: string; texts: string; menuContent: string; colors: string[]; style: string; references: string; notes: string; filesCount: number;
};

export function BriefForm({ orderId, itemId, token, locked, initial, showMenuContent }: {
  orderId: string; itemId: string; token: string | null; locked: boolean; initial: Initial; showMenuContent: boolean;
}) {
  const t = useTranslations("design");
  const tp = useTranslations("payment");
  const router = useRouter();
  const [colors, setColors] = useState(initial.colors);
  const [style, setStyle] = useState(initial.style);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-5"
      action={(fd) =>
        start(async () => {
          setError(null);
          const res = await saveBrief(fd);
          if (!res.ok) {
            const lt = loose(t), ltp = loose(tp);
            setError(ltp.has(`upload_errors.${res.error}`) ? ltp(`upload_errors.${res.error}`) : lt.has(`errors.${res.error}`) ? lt(`errors.${res.error}`) : res.error);
            return;
          }
          toast.success(t("briefSaved"));
          router.push(`/suivi/${orderId}${token ? `?t=${token}` : ""}`);
        })
      }
    >
      <p className="text-sm text-muted-foreground">{t("briefIntro")}</p>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="itemId" value={itemId} />
      {token && <input type="hidden" name="t" value={token} />}
      <input type="hidden" name="style" value={style} />
      <fieldset disabled={locked || pending} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="businessName">{t("businessName")}</Label>
          <Input id="businessName" name="businessName" defaultValue={initial.businessName} maxLength={120} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="texts">{t("texts")}</Label>
          <Textarea id="texts" name="texts" rows={4} defaultValue={initial.texts} placeholder={t("textsHint")} maxLength={4000} />
        </div>
        {showMenuContent && (
          <div className="space-y-1.5">
            <Label htmlFor="menuContent">{t("menuContent")}</Label>
            <Textarea id="menuContent" name="menuContent" rows={10} defaultValue={initial.menuContent} placeholder={t("menuContentHint")} maxLength={20000} />
          </div>
        )}
        <div className="space-y-2">
          <Label>{t("colors")}</Label>
          <div className="flex flex-wrap items-center gap-2">
            {colors.map((c, i) => (
              <div key={i} className="flex items-center gap-1 rounded-lg border p-1">
                <input
                  type="color"
                  name="colors"
                  value={c}
                  aria-label={`${t("colors")} ${i + 1}`}
                  onChange={(e) => setColors((cs) => cs.map((x, j) => (j === i ? e.target.value : x)))}
                  className="size-8 cursor-pointer rounded border-0 bg-transparent"
                />
                <button type="button" aria-label="×" onClick={() => setColors((cs) => cs.filter((_, j) => j !== i))} className="p-1 text-muted-foreground">
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {colors.length < 6 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setColors((cs) => [...cs, "#f59e0b"])}>
                <Plus className="size-3.5" /> {t("addColor")}
              </Button>
            )}
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t("style")}</legend>
          <div className="flex flex-wrap gap-2">
            {STYLES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={style === s}
                onClick={() => setStyle(s)}
                className={`rounded-lg border px-3 py-1.5 text-sm ${style === s ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`}
              >
                {t(`styles.${s}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="logo">{t("logo")}</Label>
          <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="assets">{t("assets")}</Label>
          <Input id="assets" name="assets" type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" />
          {initial.filesCount > 0 && <p className="text-xs text-muted-foreground">{t("currentFiles", { count: initial.filesCount })}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="references">{t("references")}</Label>
          <Textarea id="references" name="references" rows={2} defaultValue={initial.references} placeholder={t("referencesHint")} maxLength={2000} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="notes">{t("notes")}</Label>
          <Textarea id="notes" name="notes" rows={3} defaultValue={initial.notes} maxLength={4000} />
        </div>
        <Button type="submit" size="lg" className="w-full">{t("saveBrief")}</Button>
      </fieldset>
    </form>
  );
}
