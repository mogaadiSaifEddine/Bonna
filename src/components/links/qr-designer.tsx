"use client";
/* eslint-disable @next/next/no-img-element */
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { TemplateGallery } from "@/components/templates/template-gallery";
import { useAction } from "@/components/ui/use-action";
import { useConfirm } from "@/components/ui/confirm-dialog";
import type { TemplateView } from "@/components/templates/template-types";
import { QR_STYLES, qrColorsOk, type QrStyle } from "@/lib/links";
import type { QrTemplateData } from "@/lib/templates";
import { copyTemplate, deleteTemplate, saveQrTemplate } from "@/server/actions/templates";

export type QrTemplateView = TemplateView & { data: Partial<QrTemplateData> & Pick<QrTemplateData, "fg" | "bg" | "sizeMm" | "bleedMm" | "marks" | "logo"> };

export function QrDesigner({ linkId, hasLogo, hasWifi, defaultFg, templates = [], isAdmin = false }: { linkId: string; hasLogo: boolean; hasWifi: boolean; defaultFg: string; templates?: QrTemplateView[]; isAdmin?: boolean }) {
  const t = useTranslations("links");
  const tt = useTranslations("templates");
  const { run, pending } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [tplId, setTplId] = useState("");
  const [tplName, setTplName] = useState("");
  const [predefined, setPredefined] = useState(false);
  const current = templates.find((x) => x.id === tplId);
  const [fg, setFg] = useState(qrColorsOk(defaultFg, "#ffffff") ? defaultFg : "#000000");
  const [bg, setBg] = useState("#ffffff");
  const [style, setStyle] = useState<QrStyle>("square");
  const [logo, setLogo] = useState(false);
  const [content, setContent] = useState<"link" | "wifi">("link");
  const [size, setSize] = useState(50);
  const [bleed, setBleed] = useState(3);
  const [marks, setMarks] = useState(true);
  const ok = qrColorsOk(fg, bg);
  const snapshot = (): QrTemplateData => ({ fg, bg, style, logo: logo && hasLogo, sizeMm: size, bleedMm: bleed, marks });
  const load = (id: string) => {
    setTplId(id);
    const d = templates.find((x) => x.id === id)?.data;
    if (!d) return;
    setFg(d.fg); setBg(d.bg); setStyle(d.style ?? "square"); setLogo(d.logo && hasLogo); setSize(d.sizeMm); setBleed(d.bleedMm); setMarks(d.marks);
  };
  const url = (format: string, extra: Record<string, string> = {}) =>
    `/api/qr/${linkId}?${new URLSearchParams({ format, fg, bg, style, logo: logo ? "1" : "0", content, ...extra })}`;

  return (
    <section className="space-y-4 rounded-xl border p-4" aria-labelledby="qr-title">
      <h2 id="qr-title" className="text-lg font-semibold">{t("qr.title")}</h2>
      <div className="space-y-2 rounded-lg bg-muted/50 p-3">
        <TemplateGallery
          items={templates}
          value={tplId}
          onSelect={load}
          label={tt("qrPick")}
          mineLabel={tt("mine")}
          columns="grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4"
          preview={(x) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/qr/${linkId}?${new URLSearchParams({ format: "svg", fg: x.data.fg, bg: x.data.bg, style: x.data.style ?? "square", logo: "0" })}`} alt="" loading="lazy" className="size-full object-contain p-1" />
          )}
        />
        <div className="flex flex-wrap items-center gap-2">
          {current ? (
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => copyTemplate(current.id))}>{tt("copy")}</Button>
          ) : null}
          {current?.manage ? (
            <>
              <Button type="button" size="sm" variant="outline" disabled={pending || !ok} onClick={() => run(() => saveQrTemplate({ data: snapshot(), replaceId: current.id }))}>{tt("overwrite")}</Button>
              <>
                <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={async () => { if (await ask({ message: tt("deleteConfirm", { name: current.name }), destructive: true })) run(() => deleteTemplate(current.id), { onOk: () => setTplId("") }); }}>{tt("delete")}</Button>
                {confirmDialog}
              </>
            </>
          ) : null}
        </div>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => saveQrTemplate({ name: tplName, data: snapshot(), predefined }), { onOk: () => setTplName("") }); }}>
          <Input aria-label={tt("saveMine")} value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder={tt("namePlaceholder")} minLength={2} maxLength={80} required className="h-9 min-w-40 flex-1" />
          {isAdmin ? <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={predefined} onChange={(e) => setPredefined(e.target.checked)} /> {tt("asPredefined")}</label> : null}
          <Button type="submit" size="sm" disabled={pending || !ok}>{tt("save")}</Button>
        </form>
      </div>
      <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
        <div className="flex aspect-square items-center justify-center rounded-lg border bg-white p-2">
          {ok ? <img src={url("svg")} alt={t("qr.preview")} className="size-full" /> : <p className="p-3 text-center text-xs text-destructive">{t("qr.contrast")}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3 self-start">
          <div className="space-y-1">
            <Label htmlFor="fg">{t("qr.fg")}</Label>
            <input id="fg" type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="block h-9 w-16 rounded border" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="bg">{t("qr.bg")}</Label>
            <input id="bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="block h-9 w-16 rounded border" />
          </div>
          <div className="col-span-2 space-y-1">
            <Label id="qr-style-l">{tt("style")}</Label>
            <div role="radiogroup" aria-labelledby="qr-style-l" className="flex gap-1.5">
              {QR_STYLES.map((st) => (
                <button key={st} type="button" role="radio" aria-checked={style === st} onClick={() => setStyle(st)} className={`rounded-full border px-3 py-1.5 text-sm ${style === st ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                  {tt(`styles.${st}`)}
                </button>
              ))}
            </div>
          </div>
          {hasLogo ? (
            <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} /> {t("qr.logo")}</label>
          ) : null}
          {hasWifi ? (
            <div className="col-span-2 space-y-1">
              <Label htmlFor="content">{t("qr.content")}</Label>
              <select id="content" value={content} onChange={(e) => setContent(e.target.value as "link" | "wifi")} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                <option value="link">{t("qr.contentLink")}</option>
                <option value="wifi">{t("qr.contentWifi")}</option>
              </select>
            </div>
          ) : null}
          {/* Print settings are for the PDF only: hidden by default to keep the simple view short. */}
          <details className="col-span-2 rounded-md border p-2 text-sm">
            <summary className="min-h-11 cursor-pointer content-center font-medium">{t("qr.advanced")}</summary>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="size">{t("qr.size")}</Label>
                <Input id="size" type="number" inputMode="numeric" min={15} max={300} value={size} onChange={(e) => setSize(Number(e.target.value) || 50)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bleed">{t("qr.bleed")}</Label>
                <Input id="bleed" type="number" inputMode="decimal" min={0} max={10} step={0.5} value={bleed} onChange={(e) => setBleed(Number(e.target.value) || 0)} />
              </div>
              <label className="col-span-2 flex items-center gap-2"><input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} /> {t("qr.marks")}</label>
            </div>
          </details>
        </div>
      </div>
      {ok ? (
        <div className="flex flex-wrap gap-2">
          {[
            { label: "SVG", href: url("svg", { download: "1" }) },
            { label: "PNG", href: url("png", { px: "2048", download: "1" }) },
            { label: t("qr.pdf"), href: url("pdf", { size: String(size), bleed: String(bleed), marks: marks ? "1" : "0", download: "1" }) },
          ].map((d) => (
            <a key={d.label} href={d.href} className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
              <Download className="size-4" /> {d.label}
            </a>
          ))}
        </div>
      ) : null}
      {content === "wifi" ? <p className="text-xs text-muted-foreground">{t("qr.wifiNote")}</p> : null}
    </section>
  );
}
