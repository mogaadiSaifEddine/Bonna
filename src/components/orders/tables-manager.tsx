"use client";

import { useTranslations } from "next-intl";
import { loose } from "@/lib/i18n-dynamic";
import { useState } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RestaurantOrdering } from "@/db/schema";
import { createTable, deleteTable, regenerateTableToken, rotateAllTableTokens, saveOrderingSettings, updateTable } from "@/server/actions/tables";

export type TableRow = { id: string; label: string; area: string | null; active: boolean; token: string; openTabId: string | null };

type Props = {
  restaurantId: string;
  slug: string;
  baseUrl: string;
  tables: TableRow[];
  settings: RestaurantOrdering;
  canEdit: boolean;
  planIncludesOrdering: boolean;
};

export function TablesManager({ restaurantId, slug, baseUrl, tables, settings, canEdit, planIncludesOrdering }: Props) {
  const t = useTranslations("tables");
  const te = loose(useTranslations("orders"));
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ label: "", area: "" });
  const [newTable, setNewTable] = useState({ label: "", area: "" });
  const [form, setForm] = useState<RestaurantOrdering>(settings);

  async function run(fn: () => Promise<{ ok: boolean; error?: string; token?: string }>, okMsg?: string) {
    setBusy(true);
    try {
      const res = await fn();
      if (!res.ok) toast.error(res.error && te.has(`errors.${res.error}`) ? te(`errors.${res.error}`) : te("errors.generic"));
      else {
        if (okMsg) toast.success(okMsg);
        router.refresh();
      }
      return res;
    } catch {
      toast.error(te("errors.generic"));
      return { ok: false as const };
    } finally {
      setBusy(false);
    }
  }

  const link = (token: string) => `${baseUrl}/m/${slug}?t=${token}`;

  return (
    <div className="space-y-8">
      {!planIncludesOrdering && !canEdit ? <p className="text-sm text-muted-foreground">{t("planNotice")}</p> : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{t("title")}</h2>
          <a
            href={`/api/restaurants/${restaurantId}/tables/sheet`}
            target="_blank"
            rel="noopener"
            className="ms-auto text-sm text-primary underline-offset-2 hover:underline"
          >
            {t("qrSheet")}
          </a>
        </div>

        {tables.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : null}
        <ul className="divide-y rounded-xl border">
          {tables.map((tb) => (
            <li key={tb.id} className="space-y-2 p-3">
              {editing === tb.id ? (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await run(() => updateTable({ restaurantId, tableId: tb.id, label: draft.label, area: draft.area }), t("save"));
                    if (res.ok) setEditing(null);
                  }}
                >
                  <Input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder={t("labelPlaceholder")} aria-label={t("label")} className="max-w-48" required />
                  <Input value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value })} placeholder={t("areaPlaceholder")} aria-label={t("area")} className="max-w-48" />
                  <Button type="submit" disabled={busy}>{t("save")}</Button>
                  <Button type="button" variant="ghost" onClick={() => setEditing(null)}>{t("cancel")}</Button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{tb.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {tb.area ?? "—"} · {tb.active ? t("active") : t("inactive")}
                      {tb.openTabId ? " · ●" : ""}
                    </p>
                    <a href={link(tb.token)} target="_blank" rel="noopener" className="block truncate font-mono text-xs text-primary underline-offset-2 hover:underline" data-table-link>
                      {link(tb.token)}
                    </a>
                  </div>
                  {canEdit ? (
                    <>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setDraft({ label: tb.label, area: tb.area ?? "" }); setEditing(tb.id); }}>{t("rename")}</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => updateTable({ restaurantId, tableId: tb.id, active: !tb.active }))}>
                        {tb.active ? t("inactive") : t("active")}
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => confirm(t("regenerateConfirm")) && run(() => regenerateTableToken({ restaurantId, tableId: tb.id }), t("save"))}>
                        {t("regenerate")}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => confirm(t("deleteConfirm")) && run(() => deleteTable({ restaurantId, tableId: tb.id }))}>
                        {t("delete")}
                      </Button>
                    </>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await navigator.clipboard.writeText(link(tb.token));
                      toast.success(t("linkCopied"));
                    }}
                  >
                    {t("copyLink")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>

        {canEdit ? (
          <form
            className="flex flex-wrap items-end gap-2 rounded-xl border p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await run(() => createTable({ restaurantId, label: newTable.label, area: newTable.area }), t("add"));
              if (res.ok) setNewTable({ label: "", area: "" });
            }}
          >
            <label className="grid gap-1 text-sm">
              {t("label")}
              <Input value={newTable.label} onChange={(e) => setNewTable({ ...newTable, label: e.target.value })} placeholder={t("labelPlaceholder")} required className="max-w-48" />
            </label>
            <label className="grid gap-1 text-sm">
              {t("area")}
              <Input value={newTable.area} onChange={(e) => setNewTable({ ...newTable, area: e.target.value })} placeholder={t("areaPlaceholder")} className="max-w-48" />
            </label>
            <Button type="submit" disabled={busy || !newTable.label.trim()}>{t("add")}</Button>
          </form>
        ) : null}
      </section>

      <section className="space-y-4 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">{t("settings")}</h2>
        <fieldset disabled={!canEdit || busy} className="space-y-3">
          <Toggle label={t("enabled")} checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} />
          <Toggle label={t("dineIn")} checked={form.dineIn} onChange={(v) => setForm({ ...form, dineIn: v })} />
          <Toggle label={t("takeaway")} checked={form.takeaway} onChange={(v) => setForm({ ...form, takeaway: v })} />
          <Toggle label={t("paused")} checked={form.paused} onChange={(v) => setForm({ ...form, paused: v })} hint={t("pausedHint")} />
          <Toggle label={t("selfService")} checked={form.selfService} onChange={(v) => setForm({ ...form, selfService: v })} hint={t("selfServiceHint")} />
          <Toggle label={t("requireAcceptance")} checked={form.requireAcceptance} onChange={(v) => setForm({ ...form, requireAcceptance: v })} />
          <label className="grid max-w-xs gap-1 text-sm">
            {t("prepMinutes")}
            <Input type="number" min={0} max={240} value={form.prepMinutes} onChange={(e) => setForm({ ...form, prepMinutes: Number(e.target.value) })} />
          </label>
          <label className="grid max-w-xs gap-1 text-sm">
            {t("tokenRotation")}
            <select
              value={form.tokenRotation}
              onChange={(e) => setForm({ ...form, tokenRotation: e.target.value as RestaurantOrdering["tokenRotation"] })}
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="off">{t("tokenRotationOff")}</option>
              <option value="daily">{t("tokenRotationDaily")}</option>
              <option value="weekly">{t("tokenRotationWeekly")}</option>
            </select>
            <span className="text-xs text-muted-foreground">{t("tokenRotationHint")}</span>
          </label>
          <Button
            onClick={() => run(() => saveOrderingSettings({ restaurantId, ...form }), t("saveSettings"))}
            disabled={!canEdit || busy}
          >
            {t("saveSettings")}
          </Button>
        </fieldset>
      </section>

      <section className="space-y-2 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">{t("rotateAllTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("rotateAllHint")}</p>
        <Button
          variant="outline"
          disabled={!canEdit || busy}
          onClick={() => confirm(t("rotateAllConfirm")) && run(() => rotateAllTableTokens({ restaurantId }), t("rotateAllDone"))}
        >
          {t("rotateAllButton")}
        </Button>
      </section>
    </div>
  );
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1 size-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}
