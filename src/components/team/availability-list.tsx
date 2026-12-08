"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/components/ui/use-action";
import { setItemAvailabilityAsTeam } from "@/server/actions/team-orders";

type Category = { id: string; name: string; active: boolean; items: { id: string; name: string; available: boolean }[] };

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Managers switch dishes on and off during service ("sold out"); nothing else of the menu is editable here. */
export function AvailabilityList({ restaurantId, categories }: { restaurantId: string; categories: Category[] }) {
  const t = useTranslations("team");
  const { execute } = useAction("team");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return categories
      .map((c) => ({ ...c, items: q ? c.items.filter((i) => fold(i.name).includes(q)) : c.items }))
      .filter((c) => c.items.length > 0);
  }, [categories, query]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("availabilityHint")}</p>
      <Input type="search" className="h-11 text-base" placeholder={t("searchDishes")} aria-label={t("searchDishes")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {shown.length === 0 ? <p className="py-6 text-center text-muted-foreground">{t("noDishes")}</p> : null}
      {shown.map((c) => (
        <section key={c.id} className="space-y-2">
          <h2 className="font-semibold">
            {c.name}
            {!c.active ? <span className="ms-2 text-xs font-normal text-muted-foreground">({t("hiddenCategory")})</span> : null}
          </h2>
          <ul className="divide-y rounded-xl border bg-background">
            {c.items.map((i) => (
              <li key={i.id}>
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-3">
                  <span className={i.available ? "" : "text-muted-foreground line-through"}>{i.name}</span>
                  <Switch
                    checked={i.available}
                    disabled={busy === i.id}
                    aria-label={t("availableLabel", { name: i.name })}
                    onCheckedChange={(v) => {
                      setBusy(i.id);
                      void execute(() => setItemAvailabilityAsTeam({ restaurantId, itemId: i.id, available: v }), {
                        okMessage: v ? t("nowAvailable", { name: i.name }) : t("nowUnavailable", { name: i.name }),
                      }).finally(() => setBusy(null));
                    }}
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
