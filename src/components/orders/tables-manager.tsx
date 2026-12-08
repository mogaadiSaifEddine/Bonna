"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useUnsavedGuard } from "@/components/ui/use-unsaved-guard";
import { useAction } from "@/components/ui/use-action";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
  /** Saved QR templates (same list as the menu QR designer). */
  qrTemplates: { id: string; name: string }[];
  hasLogo: boolean;
};

export function TablesManager({ restaurantId, slug, baseUrl, tables, settings, canEdit, planIncludesOrdering, qrTemplates, hasLogo }: Props) {
  const t = useTranslations("tables");
  const tp = useTranslations("tickets");
  const { ask, confirmDialog } = useConfirm();
  const { pending: busy, execute: act } = useAction("orders");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ label: "", area: "" });
  const [newTable, setNewTable] = useState({ label: "", area: "" });
  /** Last settings the server accepted; the save bar compares the form against this. */
  const [saved, setSaved] = useState<RestaurantOrdering>(settings);
  const [form, setForm] = useState<RestaurantOrdering>(settings);
  const [qrTemplate, setQrTemplate] = useState("");
  const [qrLogo, setQrLogo] = useState(false);
  const sheetQuery = new URLSearchParams({ ...(qrTemplate ? { template: qrTemplate } : {}), ...(hasLogo ? { logo: qrLogo ? "1" : "0" } : {}) }).toString();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedGuard(dirty && canEdit);

  /** Table actions toast only when a message is given; setting saves toast through `okMsg`. */
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg?: string) => act(fn, okMsg ? { okMessage: okMsg } : { silent: true });

  /** Saves the last-accepted settings plus one change, so unsaved edits elsewhere in the form are not sent. */
  async function applyNow(patch: Partial<RestaurantOrdering>) {
    const next = { ...saved, ...patch };
    setForm((f) => ({ ...f, ...patch }));
    const res = await run(() => saveOrderingSettings({ restaurantId, ...next }));
    if (res.ok) {
      setSaved(next);
      return;
    }
    // Revert only the switch that failed, keeping any other unsaved edits.
    const reverted = Object.fromEntries(Object.keys(patch).map((k) => [k, saved[k as keyof RestaurantOrdering]]));
    setForm((f) => ({ ...f, ...reverted }));
  }

  async function saveForm() {
    const res = await run(() => saveOrderingSettings({ restaurantId, ...form }), t("saveSettings"));
    if (res.ok) setSaved(form);
  }

  const link = (token: string) => `${baseUrl}/m/${slug}?t=${token}`;

  return (
    <div className="space-y-8">
      {!planIncludesOrdering && !canEdit ? <p className="text-sm text-muted-foreground">{t("planNotice")}</p> : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{t("title")}</h2>
          <div className="ms-auto flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              {t("qrStyle")}
              <select value={qrTemplate} onChange={(e) => setQrTemplate(e.target.value)} className="h-8 rounded-md border bg-background px-2">
                <option value="">{t("qrStyleDefault")}</option>
                {qrTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                ))}
              </select>
            </label>
            {hasLogo ? (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={qrLogo} onChange={(e) => setQrLogo(e.target.checked)} />
                {t("qrLogo")}
              </label>
            ) : null}
            <a
              href={`/api/restaurants/${restaurantId}/tables/sheet${sheetQuery ? `?${sheetQuery}` : ""}`}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-11 items-center text-primary underline-offset-2 hover:underline"
            >
              {t("qrSheet")}
            </a>
          </div>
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
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          size="sm"
                          checked={tb.active}
                          disabled={busy}
                          aria-label={`${tb.label}: ${t("active")}`}
                          onCheckedChange={(v) => run(() => updateTable({ restaurantId, tableId: tb.id, active: v }))}
                        />
                        {tb.active ? t("active") : t("inactive")}
                      </label>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setDraft({ label: tb.label, area: tb.area ?? "" }); setEditing(tb.id); }}>{t("rename")}</Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant="ghost" disabled={busy} aria-label={`${t("moreActions")}: ${tb.label}`}>⋯</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={async () => {
                              if (await ask({ message: t("regenerateConfirm"), confirmLabel: t("regenerate"), destructive: true }))
                                void run(() => regenerateTableToken({ restaurantId, tableId: tb.id }), t("save"));
                            }}
                          >
                            {t("regenerate")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={async () => {
                              if (await ask({ message: t("deleteConfirm"), confirmLabel: t("delete"), destructive: true }))
                                void run(() => deleteTable({ restaurantId, tableId: tb.id }));
                            }}
                          >
                            {t("delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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

      <section className="space-y-4 rounded-xl border p-4 pb-20">
        <h2 className="text-lg font-semibold">{t("settings")}</h2>
        <fieldset disabled={!canEdit || busy} className="space-y-6">
          <SettingGroup title={t("groupOrders")}>
          <SettingSwitch
            label={t("enabled")}
            checked={form.enabled}
            onChange={(v) => applyNow({ enabled: v })}
          />
          <SettingSwitch
            label={t("paused")}
            hint={t("pausedHint")}
            checked={form.paused}
            onChange={(v) => applyNow({ paused: v })}
          />
          <SettingSwitch label={t("dineIn")} checked={form.dineIn} onChange={(v) => setForm({ ...form, dineIn: v })} />
          <SettingSwitch label={t("takeaway")} checked={form.takeaway} onChange={(v) => setForm({ ...form, takeaway: v })} />
          </SettingGroup>
          <SettingGroup title={t("groupSelfService")}>
          <SettingSwitch label={t("selfService")} hint={t("selfServiceHint")} checked={form.selfService} onChange={(v) => setForm({ ...form, selfService: v })} />
          </SettingGroup>
          <SettingGroup title={t("groupKitchen")}>
          <SettingSwitch label={t("requireAcceptance")} checked={form.requireAcceptance} onChange={(v) => setForm({ ...form, requireAcceptance: v })} />
          <label className="grid max-w-xs gap-1 text-sm">
            {t("prepMinutes")}
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={240}
              value={form.prepMinutes}
              onChange={(e) => setForm({ ...form, prepMinutes: Number(e.target.value) })}
            />
          </label>
          <label className="grid max-w-xs gap-1 text-sm">
            {t("alertAfterMinutes")}
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={60}
              value={form.alertAfterMinutes}
              onChange={(e) => setForm({ ...form, alertAfterMinutes: Number(e.target.value) })}
            />
            <span className="text-xs text-muted-foreground">{t("alertAfterMinutesHint")}</span>
          </label>
          </SettingGroup>
          <SettingGroup title={tp("groupPrinting")}>
          <label className="grid max-w-xs gap-1 text-sm">
            {tp("paper")}
            <select
              value={form.printPaper}
              onChange={(e) => setForm({ ...form, printPaper: e.target.value as RestaurantOrdering["printPaper"] })}
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="80">{tp("paper80")}</option>
              <option value="58">{tp("paper58")}</option>
              <option value="a4">{tp("paperA4")}</option>
            </select>
          </label>
          <SettingSwitch label={tp("autoPrintKitchen")} hint={tp("autoPrintKitchenHint")} checked={form.autoPrintKitchen} onChange={(v) => setForm({ ...form, autoPrintKitchen: v })} />
          <SettingSwitch label={tp("kitchenTicketPrices")} checked={form.kitchenTicketPrices} onChange={(v) => setForm({ ...form, kitchenTicketPrices: v })} />
          <p className="text-xs text-muted-foreground">{tp("nonFiscalNotice")}</p>
          </SettingGroup>
          <SettingGroup title={t("groupQr")}>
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
          </SettingGroup>
        </fieldset>

        {dirty && canEdit ? (
          <div role="region" aria-label={t("unsavedChanges")} className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 py-3 shadow-lg backdrop-blur">
            <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium">{t("unsavedChanges")}</p>
              <div className="flex gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => setForm(saved)}>{t("discardChanges")}</Button>
                <Button disabled={busy} onClick={saveForm}>{t("saveSettings")}</Button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="space-y-2 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">{t("rotateAllTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("rotateAllHint")}</p>
        <Button
          variant="outline"
          disabled={!canEdit || busy}
          onClick={async () => {
            if (await ask({ message: t("rotateAllConfirm"), confirmLabel: t("rotateAllButton"), destructive: true }))
              void run(() => rotateAllTableTokens({ restaurantId }), t("rotateAllDone"));
          }}
        >
          {t("rotateAllButton")}
        </Button>
      </section>

      {confirmDialog}
    </div>
  );
}

function SettingGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function SettingSwitch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = `setting-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <div className="flex items-start gap-3">
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-0.5" />
      <label htmlFor={id} className="text-sm">
        {label}
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </label>
    </div>
  );
}
