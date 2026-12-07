"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { useAction } from "@/components/restaurants/use-action";
import { Button } from "@/components/ui/button";
import { saveDeliveryZones } from "@/server/actions/catalogue";
import { DtInput, fromMillimes, toMillimes } from "./fields";

export function ZonesEditor({ zones }: { zones: { code: string; name: Partial<Record<string, string>>; feeMillimes: number; active: boolean }[] }) {
  const t = useTranslations("catalogueAdmin");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { pending, run } = useAction();
  const [rows, setRows] = useState(zones.map((z) => ({ ...z, fee: fromMillimes(z.feeMillimes) })));
  const [bulk, setBulk] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const out = rows.map((r) => ({ code: r.code, active: r.active, feeMillimes: toMillimes(r.fee) }));
        if (out.some((r) => r.feeMillimes === null)) return void toast.error(t("invalidAmount"));
        run(() => saveDeliveryZones(out));
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <DtInput id="bulk" label={t("bulkFee")} value={bulk} onChange={setBulk} />
        <Button type="button" variant="outline" size="sm" onClick={() => toMillimes(bulk) !== null && setRows(rows.map((r) => ({ ...r, fee: bulk })))}>{t("applyAll")}</Button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r, i) => (
          <li key={r.code} className="flex items-center gap-3 rounded-lg border p-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <input type="checkbox" checked={r.active} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} />
              <span className="truncate">{r.name[locale] || r.name.fr}</span>
            </label>
            <DtInput id={`z-${r.code}`} value={r.fee} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, fee: v } : x)))} className="w-32" />
          </li>
        ))}
      </ul>
      <Button type="submit" disabled={pending}>{tc("save")}</Button>
    </form>
  );
}
