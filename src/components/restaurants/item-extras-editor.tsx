"use client";

import { ArrowDown, ArrowUp, Globe, Plus, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriceInput } from "@/components/ui/price-input";
import type { MenuLocale } from "@/i18n/routing";
import { ALLERGEN_ICONS, MENU_ALLERGENS } from "@/lib/menu-allergens";
import { LANGUAGE_NAMES, MENU_OPTIONS_DICT } from "@/lib/menu-i18n";
import { OPTION_LIMITS, type OptionGroupDef, type OptionGroupInput } from "@/lib/menu-options";
import { formatTND, parseTND } from "@/lib/money";

/* Editable state of the item dialog's option groups. `key` is a local React key; `id` exists once saved. */
export type EditableOption = { key: string; id?: string; name: Record<string, string>; delta: string; available: boolean };
export type EditableGroup = {
  key: string;
  id?: string;
  name: Record<string, string>;
  multiple: boolean;
  required: boolean;
  minSelect: number;
  maxSelect: number | null;
  options: EditableOption[];
};

const newKey = () => Math.random().toString(36).slice(2);
const fmtDelta = (m: number) => (m ? formatTND(m).replace(/\s?DT$/, "") : "");
const clean = (r: Partial<Record<string, string>>) => Object.fromEntries(Object.entries(r).filter((e): e is [string, string] => !!e[1]));

export function toEditableGroups(groups: OptionGroupDef[]): EditableGroup[] {
  return groups.map((g) => ({
    key: g.id,
    id: g.id,
    name: clean(g.name),
    multiple: g.multiple,
    required: g.required,
    minSelect: g.minSelect,
    maxSelect: g.maxSelect,
    options: g.options.map((o) => ({ key: o.id, id: o.id, name: clean(o.name), delta: fmtDelta(o.priceDeltaMillimes), available: o.available })),
  }));
}

/** Parses an option price supplement; "" is 0. Returns null when invalid. */
export function parseDelta(s: string): number | null {
  if (!s.trim()) return 0;
  try {
    const v = parseTND(s);
    return v >= 0 && v <= OPTION_LIMITS.maxDeltaMillimes ? v : null;
  } catch {
    return null;
  }
}

/** Payload for saveItem's `extras.optionGroups`, or null when a supplement is invalid (shown inline). */
export function toGroupsPayload(groups: EditableGroup[]): OptionGroupInput[] | null {
  const out: OptionGroupInput[] = [];
  for (const g of groups) {
    const options = [];
    for (const o of g.options) {
      const d = parseDelta(o.delta);
      if (d == null) return null;
      options.push({ id: o.id, name: trimAll(o.name), priceDeltaMillimes: d, available: o.available });
    }
    out.push({ id: g.id, name: trimAll(g.name), multiple: g.multiple, required: g.required, minSelect: g.minSelect, maxSelect: g.maxSelect, options });
  }
  return out;
}
const trimAll = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));

const move = <T,>(list: T[], i: number, by: number) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

/* ------------------------------ localized name ------------------------------ */

function LocalizedName({ value, onChange, languages, defaultLanguage, label, placeholder }: {
  value: Record<string, string>; onChange: (v: Record<string, string>) => void; languages: MenuLocale[]; defaultLanguage: MenuLocale; label: string; placeholder?: string;
}) {
  const t = useTranslations("menuEditor");
  const id = useId();
  const [open, setOpen] = useState(false);
  const others = languages.filter((l) => l !== defaultLanguage);
  const done = others.filter((l) => value[l]?.trim()).length;
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <div className="flex items-center gap-1">
        <Input
          id={id}
          aria-label={`${label} (${LANGUAGE_NAMES[defaultLanguage]})`}
          placeholder={placeholder ?? label}
          value={value[defaultLanguage] ?? ""}
          maxLength={80}
          dir={defaultLanguage === "ar" ? "rtl" : "ltr"}
          onChange={(e) => onChange({ ...value, [defaultLanguage]: e.target.value })}
        />
        {others.length ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={done < others.length ? "text-amber-700" : "text-muted-foreground"}
            aria-expanded={open}
            aria-label={t("options.translations")}
            title={t("options.translations")}
            onClick={() => setOpen((o) => !o)}
          >
            <Globe className="size-4" aria-hidden /> <span className="tabular-nums text-xs">{done}/{others.length}</span>
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {others.map((l) => (
            <Input
              key={l}
              aria-label={`${label} (${LANGUAGE_NAMES[l]})`}
              placeholder={LANGUAGE_NAMES[l]}
              value={value[l] ?? ""}
              maxLength={80}
              dir={l === "ar" ? "rtl" : "ltr"}
              onChange={(e) => onChange({ ...value, [l]: e.target.value })}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------- option groups ------------------------------ */

export function OptionGroupsEditor({ value, onChange, languages, defaultLanguage }: {
  value: EditableGroup[]; onChange: (v: EditableGroup[]) => void; languages: MenuLocale[]; defaultLanguage: MenuLocale;
}) {
  const t = useTranslations("menuEditor");
  const setGroup = (key: string, patch: Partial<EditableGroup>) => onChange(value.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  const addGroup = () =>
    onChange([...value, { key: newKey(), name: {}, multiple: false, required: true, minSelect: 1, maxSelect: 1, options: [{ key: newKey(), name: {}, delta: "", available: true }] }]);

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{t("options.title")}</legend>
      <p className="text-xs text-muted-foreground">{t("options.hint")}</p>
      {value.map((g, gi) => {
        const optionCount = g.options.length;
        const setOption = (key: string, patch: Partial<EditableOption>) => setGroup(g.key, { options: g.options.map((o) => (o.key === key ? { ...o, ...patch } : o)) });
        return (
          <div key={g.key} className="space-y-3 rounded-lg border p-3">
            <div className="flex items-start gap-1">
              <LocalizedName value={g.name} onChange={(name) => setGroup(g.key, { name })} languages={languages} defaultLanguage={defaultLanguage} label={t("options.groupName")} placeholder={t("options.groupPlaceholder")} />
              <Button type="button" size="icon" variant="ghost" aria-label={t("options.moveUp")} disabled={gi === 0} onClick={() => onChange(move(value, gi, -1))}><ArrowUp className="size-4" /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={t("options.moveDown")} disabled={gi === value.length - 1} onClick={() => onChange(move(value, gi, 1))}><ArrowDown className="size-4" /></Button>
              <Button type="button" size="icon" variant="ghost" className="text-destructive" aria-label={t("options.removeGroup")} onClick={() => onChange(value.filter((x) => x.key !== g.key))}><Trash2 className="size-4" /></Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <label className="flex items-center gap-1.5">
                <input type="radio" name={`kind-${g.key}`} checked={!g.multiple} onChange={() => setGroup(g.key, { multiple: false, maxSelect: 1, minSelect: g.required ? 1 : 0 })} />
                {t("options.single")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" name={`kind-${g.key}`} checked={g.multiple} onChange={() => setGroup(g.key, { multiple: true, maxSelect: null })} />
                {t("options.multiple")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={g.required} onChange={(e) => setGroup(g.key, { required: e.target.checked, minSelect: e.target.checked ? Math.max(1, g.minSelect) : 0 })} />
                {t("options.required")}
              </label>
              {g.multiple ? (
                <>
                  {g.required ? (
                    <label className="flex items-center gap-1.5">
                      {t("options.min")}
                      <Input type="number" min={1} max={optionCount} value={g.minSelect || 1} className="h-8 w-16" onChange={(e) => setGroup(g.key, { minSelect: Math.max(1, Math.min(optionCount, Number(e.target.value) || 1)) })} />
                    </label>
                  ) : null}
                  <label className="flex items-center gap-1.5">
                    {t("options.max")}
                    <Input
                      type="number"
                      min={1}
                      max={optionCount}
                      placeholder={t("options.noLimit")}
                      value={g.maxSelect ?? ""}
                      className="h-8 w-20"
                      onChange={(e) => setGroup(g.key, { maxSelect: e.target.value ? Math.max(1, Math.min(OPTION_LIMITS.maxOptionsPerGroup, Number(e.target.value) || 1)) : null })}
                    />
                  </label>
                </>
              ) : null}
            </div>
            <ul className="space-y-2">
              {g.options.map((o, oi) => {
                const bad = parseDelta(o.delta) == null;
                return (
                  <li key={o.key} className="flex flex-wrap items-start gap-1 sm:flex-nowrap">
                    <LocalizedName value={o.name} onChange={(name) => setOption(o.key, { name })} languages={languages} defaultLanguage={defaultLanguage} label={t("options.optionName")} />
                    <PriceInput id={`delta-${o.key}`} value={o.delta} onChange={(delta) => setOption(o.key, { delta })} error={bad ? t("errors.price") : undefined} className="w-32 shrink-0" />
                    <label className="flex h-9 items-center gap-1 px-1 text-xs" title={t("available")}>
                      <input type="checkbox" checked={o.available} onChange={(e) => setOption(o.key, { available: e.target.checked })} />
                      <span className="sr-only sm:not-sr-only">{t("available")}</span>
                    </label>
                    <Button type="button" size="icon" variant="ghost" aria-label={t("options.moveUp")} disabled={oi === 0} onClick={() => setGroup(g.key, { options: move(g.options, oi, -1) })}><ArrowUp className="size-4" /></Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={t("options.removeOption")}
                      disabled={g.options.length <= 1}
                      onClick={() => setGroup(g.key, { options: g.options.filter((x) => x.key !== o.key) })}
                    >
                      <X className="size-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
            {g.options.length < OPTION_LIMITS.maxOptionsPerGroup ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setGroup(g.key, { options: [...g.options, { key: newKey(), name: {}, delta: "", available: true }] })}>
                <Plus className="size-4" /> {t("options.addOption")}
              </Button>
            ) : null}
          </div>
        );
      })}
      {value.length < OPTION_LIMITS.maxGroups ? (
        <Button type="button" size="sm" variant="outline" onClick={addGroup}>
          <Plus className="size-4" /> {t("options.addGroup")}
        </Button>
      ) : null}
    </fieldset>
  );
}

/* --------------------------------- allergens -------------------------------- */

export function AllergensField({ value, onChange, language }: { value: string[]; onChange: (v: string[]) => void; language: MenuLocale }) {
  const t = useTranslations("menuEditor");
  const names = MENU_OPTIONS_DICT[language].allergenNames;
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{t("allergens.title")}</legend>
      <p className="mb-2 text-xs text-muted-foreground">{t("allergens.hint")}</p>
      <div className="flex flex-wrap gap-2">
        {MENU_ALLERGENS.map((a) => (
          <label key={a} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs">
            <input type="checkbox" checked={value.includes(a)} onChange={(e) => onChange(e.target.checked ? [...value, a] : value.filter((x) => x !== a))} />
            <span aria-hidden>{ALLERGEN_ICONS[a]}</span> {names[a]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* -------------------------------- suggestions ------------------------------- */

export function SuggestionsField({ value, onChange, candidates }: {
  value: string[]; onChange: (v: string[]) => void; candidates: { id: string; name: string; category: string }[];
}) {
  const t = useTranslations("menuEditor");
  const id = useId();
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const left = candidates.filter((c) => !value.includes(c.id));
  const categories = [...new Set(left.map((c) => c.category))];
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t("suggestions.title")}</legend>
      <p className="text-xs text-muted-foreground">{t("suggestions.hint")}</p>
      {value.length ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((sid) => (
            <li key={sid} className="flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 ps-3 pe-1 text-xs">
              {byId.get(sid)?.name ?? "—"}
              <button type="button" className="rounded-full p-1 hover:bg-muted" aria-label={t("suggestions.remove")} onClick={() => onChange(value.filter((x) => x !== sid))}>
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length < OPTION_LIMITS.maxSuggestions && left.length ? (
        <div className="space-y-1">
          <Label htmlFor={id} className="sr-only">{t("suggestions.pick")}</Label>
          <select id={id} value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
            <option value="">{t("suggestions.pick")}</option>
            {categories.map((cat) => (
              <optgroup key={cat} label={cat}>
                {left.filter((c) => c.category === cat).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      ) : null}
    </fieldset>
  );
}
