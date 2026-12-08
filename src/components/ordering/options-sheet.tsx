"use client";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { OptionsDict, OrderingDict } from "@/lib/menu-i18n";
import { validateSelection, type PublicOptionGroup } from "@/lib/menu-options";
import { money } from "@/lib/money";
import { useOrdering, type OrderableItem } from "./ordering-context";

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/**
 * Sheets are portaled to <body>, outside #menu-root where the theme variables live:
 * copy the colour variables so themed buttons keep the restaurant's colours.
 */
export function menuThemeVars(): React.CSSProperties {
  if (typeof document === "undefined") return {};
  const root = document.getElementById("menu-root");
  if (!root) return {};
  const cs = getComputedStyle(root);
  const out: Record<string, string> = {};
  for (const k of ["--m-primary", "--m-on-primary", "--m-accent", "--m-on-accent", "--m-radius"]) {
    const v = cs.getPropertyValue(k).trim();
    if (v) out[k] = v;
  }
  return out as React.CSSProperties;
}

/** "Required · choose 1", "Optional · up to 3"… */
export function groupHint(g: Pick<PublicOptionGroup, "min" | "max">, t: OptionsDict): string {
  const rule = g.min === g.max ? fill(t.chooseExactly, { n: g.max }) : g.min === 0 ? fill(t.chooseUpTo, { max: g.max }) : fill(t.chooseBetween, { min: g.min, max: g.max });
  return `${g.min > 0 ? t.required : t.optional} · ${rule}`;
}

/** Initial choice: the first available option of each required single-choice group (fewer taps). */
function defaults(groups: PublicOptionGroup[]): Record<string, string[]> {
  return Object.fromEntries(
    groups.map((g) => {
      const first = g.options.find((o) => o.available);
      return [g.id, !g.multiple && g.min > 0 && first ? [first.id] : []];
    }),
  );
}

/** Selection sheet shown when adding an item that has options. */
export function OptionsSheet({
  item,
  open,
  onOpenChange,
  labels,
  optLabels,
  onAdded,
}: {
  item: OrderableItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: OrderingDict;
  optLabels: OptionsDict;
  onAdded?: () => void;
}) {
  const { unitPrice, add } = useOrdering();
  const [selected, setSelected] = useState<Record<string, string[]>>(() => defaults(item.optionGroups));
  const [quantity, setQuantity] = useState(1);
  const [style] = useState(menuThemeVars);

  const ids = useMemo(() => item.optionGroups.flatMap((g) => g.options.filter((o) => selected[g.id]?.includes(o.id)).map((o) => o.id)), [item.optionGroups, selected]);
  const selection = validateSelection(item.optionGroups, ids);
  const base = unitPrice(item.prices);
  const unit = base == null ? null : base + (selection.ok ? selection.deltaMillimes : 0);

  const toggle = (g: PublicOptionGroup, optionId: string, checked: boolean) =>
    setSelected((cur) => {
      const mine = cur[g.id] ?? [];
      if (!g.multiple) return { ...cur, [g.id]: checked ? [optionId] : [] };
      return { ...cur, [g.id]: checked ? [...mine, optionId].slice(-g.max) : mine.filter((x) => x !== optionId) };
    });

  const submit = () => {
    if (!selection.ok || base == null) return;
    add(
      {
        menuItemId: item.menuItemId,
        name: item.name,
        prices: item.prices,
        options: selection.chosen.map(({ option }) => ({ id: option.id, name: option.name, priceDeltaMillimes: option.priceDeltaMillimes })),
      },
      quantity,
    );
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(10);
    onOpenChange(false);
    onAdded?.();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={style}>
        <SheetHeader className="p-0 pt-2 text-start">
          <SheetTitle className="pe-8 text-lg">{item.name}</SheetTitle>
          <SheetDescription className="sr-only">{optLabels.choose}</SheetDescription>
        </SheetHeader>

        {item.optionGroups.map((g) => {
          const mine = selected[g.id] ?? [];
          const missing = !selection.ok && selection.groupId === g.id;
          return (
            <fieldset key={g.id} className="space-y-2">
              <legend className="flex w-full flex-wrap items-baseline justify-between gap-2">
                <span className="text-base font-semibold">{g.name}</span>
                <span className={`text-xs ${missing && g.min > 0 ? "font-semibold text-red-700" : "opacity-70"}`}>{groupHint(g, optLabels)}</span>
              </legend>
              <div className="grid gap-1.5">
                {g.options.map((o) => {
                  const checked = mine.includes(o.id);
                  const full = g.multiple && !checked && mine.length >= g.max;
                  return (
                    <label
                      key={o.id}
                      className={`flex min-h-12 items-center gap-3 rounded-lg border-2 px-3 text-base ${checked ? "border-[var(--m-primary,currentColor)]" : "border-black/10"} ${!o.available || full ? "opacity-50" : "cursor-pointer"}`}
                    >
                      <input
                        type={g.multiple ? "checkbox" : "radio"}
                        name={`opt-${g.id}`}
                        className="size-5 shrink-0"
                        checked={checked}
                        disabled={!o.available || full}
                        onChange={(e) => toggle(g, o.id, e.target.checked)}
                      />
                      <span className="min-w-0 flex-1">{o.name}</span>
                      {!o.available ? (
                        <span className="text-sm">{optLabels.soldOut}</span>
                      ) : o.priceDeltaMillimes > 0 ? (
                        <span className="text-sm tabular-nums"><bdi dir="ltr">+{money(o.priceDeltaMillimes)}</bdi></span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}

        <div className="flex items-center gap-3 pt-1">
          <div className="flex items-center gap-1" role="group" aria-label={labels.qty}>
            <button type="button" aria-label={labels.decrease} disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="grid size-11 place-items-center rounded-md border disabled:opacity-40">
              <Minus className="size-5" />
            </button>
            <span className="min-w-6 text-center text-base font-semibold tabular-nums">{quantity}</span>
            <button type="button" aria-label={labels.increase} disabled={quantity >= 20} onClick={() => setQuantity((q) => Math.min(20, q + 1))} className="grid size-11 place-items-center rounded-md border disabled:opacity-40">
              <Plus className="size-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={!selection.ok || unit == null}
            className="min-h-12 flex-1 rounded-lg px-4 py-3 text-base font-semibold disabled:opacity-50"
            style={{ backgroundColor: "var(--m-primary, #111)", color: "var(--m-on-primary, #fff)" }}
          >
            {unit == null ? labels.noPrice : fill(optLabels.addWithTotal, { total: money(unit * quantity) })}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
