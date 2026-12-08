"use client";
import { RotateCcw, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TemplateGallery } from "@/components/templates/template-gallery";
import type { TemplateView } from "@/components/templates/template-types";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loose } from "@/lib/i18n-dynamic";
import {
  CATNAVS, DENSITIES, HEADERS, IMAGE_SHAPES, LAYOUTS, MENU_FONTS, PRICE_STYLES, RADII, resolveTheme, themeContrastIssues, themeProps,
  type MenuFont, type MenuTheme,
} from "@/lib/menu-theme";
import type { ThemeTemplateData } from "@/lib/templates";
import { saveMenuDesign } from "@/server/actions/menu-design";
import { copyTemplate, deleteTemplate, saveThemeTemplate } from "@/server/actions/templates";
import { useAction } from "@/components/ui/use-action";

export type ThemeTemplateView = TemplateView & { data: ThemeTemplateData };

type Group = "layout" | "radius" | "header" | "catNav" | "imageShape" | "priceStyle" | "density";
const OPTIONS: Record<Group, readonly string[]> = { layout: LAYOUTS, radius: RADII, header: HEADERS, catNav: CATNAVS, imageShape: IMAGE_SHAPES, priceStyle: PRICE_STYLES, density: DENSITIES };
const ANNOUNCE_LANGS = ["fr", "ar", "en", "de", "it", "ru"] as const;

function Segmented({ label, value, options, onChange, name }: { label: string; value: string; options: { v: string; l: string }[]; onChange: (v: string) => void; name: string }) {
  return (
    <div className="space-y-1.5">
      <p id={`seg-${name}`} className="text-sm font-medium">{label}</p>
      <div role="radiogroup" aria-labelledby={`seg-${name}`} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            onClick={() => onChange(o.v)}
            className={`rounded-full border px-3 py-1.5 text-sm ${value === o.v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Swatch({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)} className="block h-10 w-full min-w-14 rounded border" />
    </div>
  );
}

export function DesignStudio({
  restaurantId, slug, languages, canEdit, isAdmin, primary: p0, accent: a0, theme: th0, templates,
}: {
  restaurantId: string;
  slug: string;
  languages: string[];
  canEdit: boolean;
  isAdmin: boolean;
  primary: string;
  accent: string;
  theme: MenuTheme;
  templates: ThemeTemplateView[];
}) {
  const t = useTranslations("design");
  const tt = useTranslations("templates");
  const lt = loose(t);
  const { run, pending } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [primary, setPrimary] = useState(p0);
  const [accent, setAccent] = useState(a0);
  const [theme, setTheme] = useState<MenuTheme>(th0);
  const [tpl, setTpl] = useState("");
  const [tplName, setTplName] = useState("");
  const [predefined, setPredefined] = useState(false);
  const [lang, setLang] = useState(languages[0]);
  const frame = useRef<HTMLIFrameElement>(null);

  const set = <K extends keyof MenuTheme>(k: K, v: MenuTheme[K]) => setTheme((x) => ({ ...x, [k]: v }));
  const issues = useMemo(() => themeContrastIssues(theme, primary), [theme, primary]);
  const dirty = JSON.stringify([primary, accent, theme]) !== JSON.stringify([p0, a0, th0]);

  // Live preview: push the unsaved look into the menu frame (same origin).
  const push = useCallback(() => {
    const { vars, attrs } = themeProps(theme, primary, accent);
    frame.current?.contentWindow?.postMessage({ type: "bonna-theme", vars, attrs, announcement: theme.announcement[lang as "fr"] ?? "" }, location.origin);
  }, [theme, primary, accent, lang]);
  useEffect(push, [push]);

  const applyTemplate = (id: string) => {
    setTpl(id);
    const d = templates.find((x) => x.id === id)?.data;
    if (!d) return;
    setPrimary(d.primary);
    setAccent(d.accent);
    setTheme((cur) => ({ ...resolveTheme(d.theme), announcement: cur.announcement })); // keep the owner's announcement
  };
  const current = templates.find((x) => x.id === tpl);
  const fontOptions = (Object.keys(MENU_FONTS) as MenuFont[]).map((k) => ({ v: k, l: MENU_FONTS[k].label }));
  const opt = (g: Group) => OPTIONS[g].map((v) => ({ v, l: lt(`opt.${g}.${v}`) }));
  const src = `/m/${slug}${lang === languages[0] ? "" : `/${lang}`}?preview=1`;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        {!canEdit ? <p className="rounded-lg bg-muted p-3 text-sm">{t("readOnly")}</p> : null}

        <section className="space-y-3" aria-labelledby="d-tpl">
          <h2 id="d-tpl" className="text-lg font-semibold">{t("templates")}</h2>
          <p className="text-sm text-muted-foreground">{t("templatesHint")}</p>
          <TemplateGallery
            items={templates}
            value={tpl}
            onSelect={applyTemplate}
            label={t("templates")}
            mineLabel={tt("mine")}
            meta={(x) => x.description ?? ""}
            columns="grid-cols-2 sm:grid-cols-4"
            preview={(x) => {
              const d = x.data;
              const f = MENU_FONTS[d.theme.headingFont]?.family;
              return (
                <span className="flex size-full flex-col justify-between p-2" style={{ background: d.theme.background, color: d.theme.text }}>
                  <span className="text-lg leading-none" style={{ fontFamily: f ? `${f}, serif` : undefined }}>Aa</span>
                  <span className="flex gap-1" aria-hidden>
                    {[d.primary, d.accent, d.theme.surface].map((c) => <span key={c} className="size-3.5 rounded-full border" style={{ background: c }} />)}
                  </span>
                </span>
              );
            }}
          />
        </section>

        <fieldset className="space-y-3 rounded-xl border p-4" disabled={!canEdit}>
          <legend className="px-1 text-lg font-semibold">{t("colors")}</legend>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            <Swatch id="c-primary" label={t("primary")} value={primary} onChange={setPrimary} />
            <Swatch id="c-accent" label={t("accent")} value={accent} onChange={setAccent} />
            <Swatch id="c-bg" label={t("background")} value={theme.background} onChange={(v) => set("background", v)} />
            <Swatch id="c-surface" label={t("surface")} value={theme.surface} onChange={(v) => set("surface", v)} />
            <Swatch id="c-text" label={t("text")} value={theme.text} onChange={(v) => set("text", v)} />
          </div>
          {issues.map((i) => <p key={i} role="alert" className="text-sm text-destructive">{lt(`issues.${i}`)}</p>)}
        </fieldset>

        <fieldset className="space-y-3 rounded-xl border p-4" disabled={!canEdit}>
          <legend className="px-1 text-lg font-semibold">{t("typography")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["headingFont", "bodyFont"] as const).map((k) => (
              <div key={k} className="space-y-1">
                <Label htmlFor={`f-${k}`}>{t(k)}</Label>
                <select id={`f-${k}`} value={theme[k]} onChange={(e) => set(k, e.target.value as MenuFont)} className="h-10 w-full rounded-md border bg-background px-2 text-sm">
                  {fontOptions.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("fontHint")}</p>
        </fieldset>

        <fieldset className="space-y-4 rounded-xl border p-4" disabled={!canEdit}>
          <legend className="px-1 text-lg font-semibold">{t("style")}</legend>
          {(Object.keys(OPTIONS) as Group[]).map((g) => (
            <Segmented key={g} name={g} label={t(`group.${g}`)} value={theme[g]} options={opt(g)} onChange={(v) => set(g, v as never)} />
          ))}
        </fieldset>

        <fieldset className="space-y-3 rounded-xl border p-4" disabled={!canEdit}>
          <legend className="px-1 text-lg font-semibold">{t("announcement")}</legend>
          <p className="text-sm text-muted-foreground">{t("announcementHint")}</p>
          {ANNOUNCE_LANGS.filter((l) => languages.includes(l)).map((l) => (
            <div key={l} className="flex items-center gap-2">
              <span className="w-8 text-xs font-medium uppercase">{l}</span>
              <Input aria-label={`${t("announcement")} (${l.toUpperCase()})`} dir={l === "ar" ? "rtl" : "ltr"} maxLength={160} value={theme.announcement[l] ?? ""} onChange={(e) => set("announcement", { ...theme.announcement, [l]: e.target.value })} />
            </div>
          ))}
        </fieldset>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur">
          <Button disabled={!canEdit || pending || !dirty || issues.length > 0} onClick={() => run(() => saveMenuDesign({ restaurantId, primaryColor: primary, accentColor: accent, theme }))}>
            <Save className="size-4" /> {t("save")}
          </Button>
          <Button variant="outline" disabled={!dirty} onClick={() => { setPrimary(p0); setAccent(a0); setTheme(th0); setTpl(""); }}>
            <RotateCcw className="size-4" /> {t("reset")}
          </Button>
          {dirty ? <span className="text-sm text-muted-foreground">{t("unsaved")}</span> : null}
        </div>

        {canEdit ? (
          <section className="space-y-2 rounded-xl border border-dashed p-4" aria-labelledby="d-save-tpl">
            <h2 id="d-save-tpl" className="font-medium">{t("saveTemplateTitle")}</h2>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); run(() => saveThemeTemplate({ name: tplName, data: { primary, accent, theme }, predefined }), { onOk: () => setTplName("") }); }}
            >
              <Input aria-label={tt("saveMine")} value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder={tt("namePlaceholder")} minLength={2} maxLength={80} required className="min-w-48 flex-1" />
              {isAdmin ? <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={predefined} onChange={(e) => setPredefined(e.target.checked)} /> {tt("asPredefined")}</label> : null}
              <Button type="submit" variant="outline" disabled={pending || issues.length > 0}>{tt("save")}</Button>
            </form>
            {current ? (
              <div className="flex gap-2 pt-1">
                <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(() => copyTemplate(current.id))}>{tt("copy")}</Button>
                {current.manage ? (
                  <>
                    <Button type="button" size="sm" variant="ghost" disabled={pending || issues.length > 0} onClick={() => run(() => saveThemeTemplate({ data: { primary, accent, theme }, replaceId: current.id }))}>{tt("overwrite")}</Button>
                    <>
                      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={async () => { if (await ask({ message: tt("deleteConfirm", { name: current.name }), destructive: true })) run(() => deleteTemplate(current.id), { onOk: () => setTpl("") }); }}>{tt("delete")}</Button>
                      {confirmDialog}
                    </>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      <aside aria-label={t("preview")} className="space-y-2 lg:sticky lg:top-4 lg:self-start">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t("preview")}</h2>
          {languages.length > 1 ? (
            <select aria-label={t("previewLanguage")} value={lang} onChange={(e) => setLang(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-sm">
              {languages.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
            </select>
          ) : null}
        </div>
        <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[2rem] border-4 border-foreground/80 bg-white shadow-md">
          <iframe key={src} ref={frame} src={src} title={t("preview")} onLoad={push} className="h-[680px] w-full" />
        </div>
        <p className="text-center text-xs text-muted-foreground">{t("previewHint")}</p>
      </aside>
    </div>
  );
}
