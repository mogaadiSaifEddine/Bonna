"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import type { OptionsDict, OrderingDict } from "@/lib/menu-i18n";
import { promptCandidates } from "@/lib/menu-suggestions";
import { money } from "@/lib/money";
import { OptionsSheet } from "./options-sheet";
import { useOrdering, type OrderableItem } from "./ordering-context";

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
const promptedKey = (slug: string) => `bonna-suggested:${slug}`;
const HIDE_AFTER_MS = 12_000;

function readPrompted(slug: string): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(promptedKey(slug)) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Small "often ordered with" card shown above the order bar right after a dish is added.
 * At most once per dish per session, only while ordering is open, dismissible, hides by itself.
 */
export function SuggestionPrompt({ labels, optLabels }: { labels: OrderingDict; optLabels: OptionsDict }) {
  const { slug, state, lines, suggestions, lastAdded, add, unitPrice } = useOrdering();
  const [shown, setShown] = useState<{ source: string; ids: string[] } | null>(null);
  const [pick, setPick] = useState<OrderableItem | null>(null);

  // React to each new "added from the menu" event (an external trigger: the cart changed).
  useEffect(() => {
    if (!lastAdded || !state?.open) return;
    const prompted = readPrompted(slug);
    const inCart = new Set(lines.map((l) => l.menuItemId));
    const ids = promptCandidates(lastAdded.menuItemId, suggestions.map, inCart, prompted).filter((id) => suggestions.items[id]);
    if (ids.length === 0) return;
    prompted.add(lastAdded.menuItemId);
    sessionStorage.setItem(promptedKey(slug), JSON.stringify([...prompted]));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown({ source: lastAdded.menuItemId, ids });
    // Only a new add event should open the prompt, not later cart edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastAdded]);

  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(null), HIDE_AFTER_MS);
    return () => clearTimeout(id);
  }, [shown]);

  const items = (shown?.ids ?? []).map((id) => suggestions.items[id]).filter((i): i is OrderableItem => !!i);

  return (
    <>
      {shown && items.length > 0 && state?.open ? (
        <div role="status" className="m-card mx-auto mb-2 w-full max-w-md p-3 shadow-lg" style={{ background: "var(--m-surface, #fff)" }}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{optLabels.suggestTitle}</p>
            <button type="button" onClick={() => setShown(null)} aria-label={optLabels.dismiss} className="grid size-9 place-items-center rounded-full opacity-70 hover:opacity-100">
              <X className="size-4" />
            </button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {items.map((it) => {
              const price = unitPrice(it.prices);
              return (
                <li key={it.menuItemId}>
                  <button
                    type="button"
                    aria-label={fill(optLabels.suggestAdd, { name: it.name })}
                    onClick={() => {
                      if (it.optionGroups.length > 0) return setPick(it);
                      add({ menuItemId: it.menuItemId, name: it.name, prices: it.prices });
                      setShown((cur) => (cur ? { ...cur, ids: cur.ids.filter((x) => x !== it.menuItemId) } : cur));
                    }}
                    className="m-btn flex min-h-11 items-center gap-2 px-3 py-2 text-sm font-medium"
                  >
                    <Plus className="size-4" aria-hidden />
                    <span>{it.name}</span>
                    {price != null ? <span className="tabular-nums opacity-80"><bdi dir="ltr">{money(price)}</bdi></span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {pick ? (
        <OptionsSheet
          item={pick}
          open
          onOpenChange={(o) => !o && setPick(null)}
          labels={labels}
          optLabels={optLabels}
          onAdded={() => setShown((cur) => (cur ? { ...cur, ids: cur.ids.filter((x) => x !== pick.menuItemId) } : cur))}
        />
      ) : null}
    </>
  );
}
