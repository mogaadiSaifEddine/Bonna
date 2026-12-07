"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatTND, parseTND } from "@/lib/money";

export type I18n = { fr: string; ar: string; en: string };
export const emptyI18n = (v?: Partial<Record<string, string>> | null): I18n => ({ fr: v?.fr ?? "", ar: v?.ar ?? "", en: v?.en ?? "" });

const LANGS = [["fr", "FR"], ["ar", "AR"], ["en", "EN"]] as const;

export function I18nFields({ id, label, value, onChange, multiline, required }: {
  id: string; label: string; value: I18n; onChange: (v: I18n) => void; multiline?: boolean; required?: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {LANGS.map(([l, tag]) => {
          const props = {
            id: `${id}-${l}`,
            value: value[l],
            dir: l === "ar" ? "rtl" : "ltr",
            required: required && l === "fr",
            "aria-label": `${label} (${tag})`,
            placeholder: tag,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [l]: e.target.value }),
          };
          return multiline ? <Textarea key={l} rows={3} {...props} /> : <Input key={l} {...props} />;
        })}
      </div>
    </fieldset>
  );
}

/** DT text ↔ millimes. Returns null for invalid input. */
export const toMillimes = (s: string): number | null => {
  if (!s.trim()) return 0;
  try {
    const v = parseTND(s);
    return v >= 0 ? v : null;
  } catch {
    return null;
  }
};
export const fromMillimes = (m: number) => formatTND(m).replace(/\s?DT$/, "");

export function DtInput({ id, label, value, onChange, className }: { id: string; label?: string; value: string; onChange: (v: string) => void; className?: string }) {
  const bad = toMillimes(value) === null;
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <div className="relative" dir="ltr">
        <Input id={id} inputMode="decimal" value={value} aria-invalid={bad} onChange={(e) => onChange(e.target.value)} className="pe-9" />
        <span className="pointer-events-none absolute inset-y-0 end-2 flex items-center text-xs text-muted-foreground">DT</span>
      </div>
    </div>
  );
}

export function NumberField({ id, label, value, onChange, min, max, step }: {
  id: string; label: string; value: number | ""; onChange: (v: number | "") => void; min?: number; max?: number; step?: number;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
    </div>
  );
}
