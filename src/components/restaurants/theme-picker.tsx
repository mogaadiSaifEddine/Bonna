"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { contrastRatio } from "@/lib/links";
import { readableOn } from "@/lib/menu-i18n";

const PRESETS = [
  { name: "Olive", primary: "#3f5b2f", accent: "#d9a441" },
  { name: "Terracotta", primary: "#9a3f22", accent: "#e8b86b" },
  { name: "Mer", primary: "#0b5d7a", accent: "#f2c14e" },
  { name: "Nuit", primary: "#1f2937", accent: "#f59e0b" },
  { name: "Rose", primary: "#9d2a5b", accent: "#f4b6c2" },
  { name: "Menthe", primary: "#0f766e", accent: "#a7f3d0" },
];

/** Colour inputs (form fields primaryColor / accentColor) with presets, contrast guard and a live swatch. */
export function ThemePicker({ primary: p0, accent: a0 }: { primary: string; accent: string }) {
  const t = useTranslations("restaurants");
  const [primary, setPrimary] = useState(p0);
  const [accent, setAccent] = useState(a0);
  const text = readableOn(primary);
  const ratio = contrastRatio(primary, text);
  return (
    <div className="space-y-3 sm:col-span-2">
      <div className="flex flex-wrap items-end gap-6">
        <div className="space-y-1.5">
          <Label htmlFor="primaryColor">{t("primaryColor")}</Label>
          <input id="primaryColor" name="primaryColor" type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="block h-10 w-16 rounded border" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="accentColor">{t("accentColor")}</Label>
          <input id="accentColor" name="accentColor" type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="block h-10 w-16 rounded border" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("presets")}>
          {PRESETS.map((x) => (
            <button
              key={x.name}
              type="button"
              title={x.name}
              aria-label={x.name}
              onClick={() => { setPrimary(x.primary); setAccent(x.accent); }}
              className="flex size-9 overflow-hidden rounded-full border"
            >
              <span className="w-1/2" style={{ backgroundColor: x.primary }} />
              <span className="w-1/2" style={{ backgroundColor: x.accent }} />
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-lg p-3 text-sm font-semibold" style={{ backgroundColor: primary, color: text }} aria-hidden>
        {t("themePreview")}
        <span className="rounded px-2 py-0.5 text-xs font-medium text-stone-900" style={{ backgroundColor: `${accent}33`, color: text }}>
          {t("themeTag")}
        </span>
      </div>
      {ratio < 4.5 ? <p role="status" className="text-sm text-amber-700">{t("lowContrast", { ratio: ratio.toFixed(1) })}</p> : null}
    </div>
  );
}
