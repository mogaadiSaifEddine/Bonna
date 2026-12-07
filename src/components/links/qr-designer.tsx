"use client";
/* eslint-disable @next/next/no-img-element */
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { qrColorsOk } from "@/lib/links";

export function QrDesigner({ linkId, hasLogo, hasWifi, defaultFg }: { linkId: string; hasLogo: boolean; hasWifi: boolean; defaultFg: string }) {
  const t = useTranslations("links");
  const [fg, setFg] = useState(qrColorsOk(defaultFg, "#ffffff") ? defaultFg : "#000000");
  const [bg, setBg] = useState("#ffffff");
  const [logo, setLogo] = useState(false);
  const [content, setContent] = useState<"link" | "wifi">("link");
  const [size, setSize] = useState(50);
  const [bleed, setBleed] = useState(3);
  const [marks, setMarks] = useState(true);
  const ok = qrColorsOk(fg, bg);
  const url = (format: string, extra: Record<string, string> = {}) =>
    `/api/qr/${linkId}?${new URLSearchParams({ format, fg, bg, logo: logo ? "1" : "0", content, ...extra })}`;

  return (
    <section className="space-y-4 rounded-xl border p-4" aria-labelledby="qr-title">
      <h2 id="qr-title" className="text-lg font-semibold">{t("qr.title")}</h2>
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
          <div className="space-y-1">
            <Label htmlFor="size">{t("qr.size")}</Label>
            <Input id="size" type="number" min={15} max={300} value={size} onChange={(e) => setSize(Number(e.target.value) || 50)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="bleed">{t("qr.bleed")}</Label>
            <Input id="bleed" type="number" min={0} max={10} step={0.5} value={bleed} onChange={(e) => setBleed(Number(e.target.value) || 0)} />
          </div>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} /> {t("qr.marks")}</label>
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
