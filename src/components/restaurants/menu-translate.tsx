"use client";

import { Languages, Loader2, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/components/ui/use-action";
import type { MenuLocale } from "@/i18n/routing";
import { loose } from "@/lib/i18n-dynamic";
import { LANGUAGE_NAMES } from "@/lib/menu-i18n";
import type { ReviewRow } from "@/lib/menu-translate";
import { applyMenuTranslations, proposeMenuTranslations, translateItemDraft } from "@/server/actions/menu-translate";
import type { Translations } from "@/server/menus";

/** Maps an action error code to a message from `menuEditor.errors`. */
function useErrorToast() {
  const t = loose(useTranslations("menuEditor"));
  return (code: string) => {
    const key = `errors.${code.split(":")[0]}`;
    toast.error(t.has(key) ? t(key) : t("errors.generic"));
  };
}

/** Small "auto" badge for machine-translated texts that no human edited yet. */
export function AutoBadge({ t }: { t: Translations }) {
  const tt = useTranslations("menuTranslate");
  const langs = Object.entries(t).filter(([, v]) => v?.auto).map(([l]) => LANGUAGE_NAMES[l as MenuLocale] ?? l);
  if (langs.length === 0) return null;
  return (
    <span title={tt("autoTitle", { languages: langs.join(", ") })} className="ms-1 inline-flex items-center rounded border px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
      {tt("auto")}
    </span>
  );
}

/* --------------------------------- full menu --------------------------------- */

type Row = ReviewRow & { selected: boolean; value: string };
const isLong = (kind: ReviewRow["kind"]) => kind === "about" || kind.endsWith(".description");

export function TranslateMenuButton({ restaurantId, languages, defaultLanguage }: { restaurantId: string; languages: MenuLocale[]; defaultLanguage: MenuLocale }) {
  const t = useTranslations("menuTranslate");
  const [open, setOpen] = useState(false);
  if (languages.length < 2) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Sparkles className="size-4" /> {t("button")}
      </Button>
      {open ? <TranslateMenuDialog restaurantId={restaurantId} languages={languages} defaultLanguage={defaultLanguage} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function TranslateMenuDialog({ restaurantId, languages, defaultLanguage, onClose }: {
  restaurantId: string; languages: MenuLocale[]; defaultLanguage: MenuLocale; onClose: () => void;
}) {
  const t = useTranslations("menuTranslate");
  const tc = useTranslations("common");
  const tk = loose(t);
  const showError = useErrorToast();
  const { pending: applying, execute } = useAction();
  const [source, setSource] = useState<MenuLocale>(defaultLanguage);
  const [targets, setTargets] = useState<MenuLocale[]>(languages.filter((l) => l !== defaultLanguage));
  const [mode, setMode] = useState<"missing" | "overwrite">("missing");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tab, setTab] = useState<MenuLocale | null>(null);

  const chosen = targets.filter((l) => l !== source);

  const translate = async () => {
    setLoading(true);
    try {
      const res = await proposeMenuTranslations({ restaurantId, source, targets: chosen, mode });
      if (!res.ok) return showError(res.error);
      if (res.rows.length === 0) return void toast.info(t("nothing"));
      if (res.failedChunks) toast.warning(t("partial"));
      setRows(res.rows.map((r) => ({ ...r, selected: true, value: r.proposed })));
      setTab(chosen.find((l) => res.rows.some((r) => r.lang === l)) ?? null);
    } catch {
      showError("ai_failed");
    } finally {
      setLoading(false);
    }
  };

  const update = (i: number, patch: Partial<Row>) => setRows((cur) => cur!.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const selected = rows?.filter((r) => r.selected && r.value.trim()) ?? [];

  const apply = () =>
    execute(
      () => applyMenuTranslations({
        restaurantId,
        rows: selected.map((r) => ({ key: r.key, lang: r.lang, text: r.value.trim(), edited: r.value.trim() !== r.proposed })),
      }),
      { okMessage: t("applied", { count: selected.length }), onOk: onClose },
    );

  const langsWithRows = rows ? chosen.filter((l) => rows.some((r) => r.lang === l)) : [];
  const visible = rows ? rows.map((r, i) => [r, i] as const).filter(([r]) => r.lang === tab) : [];

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && !applying && onClose()}>
      <DialogContent className={rows ? "max-h-[92dvh] overflow-y-auto sm:max-w-5xl" : "sm:max-w-md"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Languages className="size-5" /> {rows ? t("reviewTitle") : t("title")}</DialogTitle>
          <DialogDescription>{rows ? t("reviewHint") : t("intro")}</DialogDescription>
        </DialogHeader>

        {!rows ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="tr-source">{t("source")}</Label>
              <select id="tr-source" value={source} disabled={loading} onChange={(e) => setSource(e.target.value as MenuLocale)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                {languages.map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
              </select>
            </div>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">{t("targets")}</legend>
              <div className="flex flex-wrap gap-2">
                {languages.filter((l) => l !== source).map((l) => (
                  <label key={l} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      disabled={loading}
                      checked={targets.includes(l)}
                      onChange={(e) => setTargets((cur) => (e.target.checked ? [...cur, l] : cur.filter((x) => x !== l)))}
                    />
                    {LANGUAGE_NAMES[l]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">{t("mode")}</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="tr-mode" disabled={loading} checked={mode === "missing"} onChange={() => setMode("missing")} /> {t("modeMissing")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="tr-mode" disabled={loading} checked={mode === "overwrite"} onChange={() => setMode("overwrite")} /> {t("modeOverwrite")}
              </label>
            </fieldset>
            <p className="text-xs text-muted-foreground">{t("note")}</p>
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={loading} onClick={onClose}>{tc("cancel")}</Button>
              <Button type="button" disabled={loading || chosen.length === 0} onClick={translate}>
                {loading ? <><Loader2 className="size-4 animate-spin" /> {t("translating")}</> : <><Sparkles className="size-4" /> {t("translate")}</>}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <div role="tablist" className="flex flex-wrap items-center gap-1">
              {langsWithRows.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={tab === l}
                  onClick={() => setTab(l)}
                  className={`rounded-md border px-2.5 py-1 text-xs ${tab === l ? "bg-primary text-primary-foreground" : ""}`}
                >
                  {LANGUAGE_NAMES[l]} ({rows.filter((r) => r.lang === l && r.selected).length}/{rows.filter((r) => r.lang === l).length})
                </button>
              ))}
              <span className="ms-auto flex gap-1">
                <Button type="button" size="sm" variant="ghost" onClick={() => setRows(rows.map((r) => (r.lang === tab ? { ...r, selected: true } : r)))}>{t("selectAll")}</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setRows(rows.map((r) => (r.lang === tab ? { ...r, selected: false } : r)))}>{t("selectNone")}</Button>
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 p-2"><span className="sr-only">{t("apply")}</span></th>
                    <th className="w-40 p-2 text-start font-medium">{t("colElement")}</th>
                    <th className="p-2 text-start font-medium">{t("colSource")}</th>
                    <th className="p-2 text-start font-medium">{t("colCurrent")}</th>
                    <th className="w-[38%] p-2 text-start font-medium">{t("colProposed")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visible.map(([r, i]) => (
                    <tr key={`${r.key}|${r.lang}`} className={r.selected ? "" : "opacity-60"}>
                      <td className="p-2 align-top">
                        <input type="checkbox" aria-label={t("apply")} checked={r.selected} onChange={(e) => update(i, { selected: e.target.checked })} />
                      </td>
                      <td className="p-2 align-top">
                        <div className="text-xs text-muted-foreground">{tk(`kinds.${r.kind.replace(".", "_")}`)}</div>
                        <div className="line-clamp-2 font-medium">{r.label}</div>
                      </td>
                      <td className="p-2 align-top whitespace-pre-line" dir={source === "ar" ? "rtl" : "ltr"}>{r.source}</td>
                      <td className="p-2 align-top whitespace-pre-line text-muted-foreground" dir={r.lang === "ar" ? "rtl" : "ltr"}>
                        {r.current || <span className="italic">{t("empty")}</span>}
                      </td>
                      <td className="p-2 align-top" dir={r.lang === "ar" ? "rtl" : "ltr"}>
                        {isLong(r.kind) ? (
                          <Textarea rows={3} aria-label={t("colProposed")} value={r.value} onChange={(e) => update(i, { value: e.target.value, selected: true })} />
                        ) : (
                          <Input aria-label={t("colProposed")} value={r.value} onChange={(e) => update(i, { value: e.target.value, selected: true })} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DialogFooter className="gap-2 sm:justify-between">
              <Button type="button" variant="ghost" disabled={applying} onClick={() => setRows(null)}>{t("back")}</Button>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" disabled={applying} onClick={onClose}>{tc("cancel")}</Button>
                <Button type="button" disabled={applying || selected.length === 0} onClick={() => void apply()}>
                  {applying ? <Loader2 className="size-4 animate-spin" /> : null} {t("applyCount", { count: selected.length })}
                </Button>
              </div>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------------- one item ---------------------------------- */

/**
 * Item dialog helper: fills the missing languages of the form with AI translations (unsaved).
 * `onFill` receives the merged translations and the languages that were filled.
 */
export function ItemTranslateButton({ restaurantId, defaultLanguage, value, categoryName, onFill }: {
  restaurantId: string;
  defaultLanguage: MenuLocale;
  value: Translations;
  categoryName?: string;
  onFill: (next: Translations, filled: MenuLocale[]) => void;
}) {
  const t = useTranslations("menuTranslate");
  const showError = useErrorToast();
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setLoading(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(value).filter(([, v]) => v?.name?.trim()).map(([l, v]) => [l, { name: v.name.trim().slice(0, 120), description: (v.description ?? "").trim().slice(0, 500) }]),
      );
      const res = await translateItemDraft({ restaurantId, source: defaultLanguage, categoryName: categoryName?.slice(0, 120), t: payload });
      if (!res.ok) return showError(res.error);
      const filled = Object.keys(res.t) as MenuLocale[];
      if (filled.length === 0) return void toast.info(t("itemComplete"));
      const next: Translations = { ...value };
      for (const l of filled) {
        const cur = value[l];
        const r = res.t[l]!;
        next[l] = { name: cur?.name?.trim() || r.name || "", description: cur?.description?.trim() || r.description || null };
      }
      onFill(next, filled);
      toast.success(t("itemFilled"));
    } catch {
      showError("ai_failed");
    } finally {
      setLoading(false);
    }
  };
  return (
    <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void run()}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {t("itemButton")}
    </Button>
  );
}
