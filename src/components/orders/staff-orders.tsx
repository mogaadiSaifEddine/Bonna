"use client";

import { useTranslations } from "next-intl";
import { loose } from "@/lib/i18n-dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/money";
import { waLink } from "@/lib/whatsapp";
import { closeTab, moveTab, resolveService, setOrderStatus } from "@/server/actions/menu-orders";
import type { Board, BoardOrder, BoardTab } from "@/server/menu-orders";

type ActionResult = { ok: true } | { ok: false; error: string };
type Props = {
  restaurantId: string;
  initial: Board;
  tables: { id: string; label: string; area: string | null }[];
  canAct: boolean;
  /** Self-service shop: show the WhatsApp "ready for pickup" prompt on takeaway orders. */
  selfService: boolean;
};

const minutesAgo = (iso: string, nowIso: string) => Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(iso)) / 60000));

/** Staff board (orders by status) and tabs view. Polls every 5 s; plays a sound on new orders when enabled. */
export function StaffOrders({ restaurantId, initial, tables, canAct, selfService }: Props) {
  const t = useTranslations("orders");
  const te = loose(useTranslations("orders"));
  const [board, setBoard] = useState<Board>(initial);
  const [view, setView] = useState<"board" | "tabs">("board");
  const [soundOn, setSoundOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reasonFor, setReasonFor] = useState<{ orderId: string; to: "rejected" | "cancelled" } | null>(null);
  const [reason, setReason] = useState("");
  const seen = useRef<Set<string>>(new Set(initial.orders.filter((o) => o.status === "pending").map((o) => o.id)));
  const audio = useRef<AudioContext | null>(null);
  const baseTitle = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/board`, { cache: "no-store" });
      if (res.ok) setBoard((await res.json()) as Board);
    } catch {
      /* keep the last good board */
    }
  }, [restaurantId]);

  useEffect(() => {
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [refresh]);

  const pending = board.orders.filter((o) => o.status === "pending");

  // New pending orders: beep (once sound is enabled) and show a count in the tab title.
  useEffect(() => {
    if (baseTitle.current === null) baseTitle.current = document.title;
    const fresh = pending.filter((o) => !seen.current.has(o.id));
    if (fresh.length && soundOn && audio.current) beep(audio.current);
    pending.forEach((o) => seen.current.add(o.id));
    document.title = pending.length ? `(${pending.length}) ${baseTitle.current}` : baseTitle.current;
  }, [pending, soundOn]);

  useEffect(() => () => {
    if (baseTitle.current) document.title = baseTitle.current;
  }, []);

  function enableSound() {
    audio.current = new AudioContext();
    setSoundOn(true);
  }

  async function act(run: () => Promise<ActionResult>) {
    setBusy(true);
    try {
      const res = await run();
      if (!res.ok) toast.error(te.has(`errors.${res.error}`) ? te(`errors.${res.error}`) : te("errors.generic"));
    } catch {
      toast.error(te("errors.generic"));
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  const setStatus = (orderId: string, to: Parameters<typeof setOrderStatus>[0]["to"], why?: string) =>
    act(() => setOrderStatus({ restaurantId, orderId, to, reason: why ?? null }));

  const columns: { key: "pending" | "active" | "ready"; title: string; orders: BoardOrder[] }[] = [
    { key: "pending", title: t("columns.pending"), orders: board.orders.filter((o) => o.status === "pending") },
    { key: "active", title: t("columns.active"), orders: board.orders.filter((o) => o.status === "accepted" || o.status === "preparing") },
    { key: "ready", title: t("columns.ready"), orders: board.orders.filter((o) => o.status === "ready") },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5" role="tablist">
          {(["board", "tabs"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1.5 text-sm ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {v === "board" ? t("board") : `${t("tabs")} (${board.tabs.length})`}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">● {t("live")}</span>
        <div className="ms-auto flex items-center gap-2">
          {pending.length ? <span className="text-sm font-medium">{t("newOrders", { count: pending.length })}</span> : null}
          {soundOn ? (
            <span className="text-sm text-muted-foreground">{t("soundOn")}</span>
          ) : (
            <Button size="sm" variant="outline" onClick={enableSound}>{t("enableSound")}</Button>
          )}
        </div>
      </div>

      {view === "board" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {columns.map((c) => (
            <section key={c.key} aria-label={c.title} className="space-y-3 rounded-xl border bg-muted/30 p-3">
              <h2 className="flex items-center justify-between text-base font-semibold">
                {c.title} <span className="text-sm text-muted-foreground">{c.orders.length}</span>
              </h2>
              {c.orders.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{t("noOrders")}</p> : null}
              {c.orders.map((o) => (
                <article key={o.id} className="space-y-2 rounded-lg border bg-background p-3 text-base">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xl font-bold">{t("orderNumber", { seq: o.seq })}</span>
                    <span className="text-sm text-muted-foreground">{t("minutesAgo", { count: minutesAgo(o.createdAt, board.serverTime) })}</span>
                  </div>
                  <p className="font-semibold">
                    {o.kind === "dine_in" ? t("table", { label: o.tableLabel ?? "?" }) : t("takeaway")}
                    {o.pickupAt ? <span className="font-normal text-muted-foreground"> · {t("pickup", { time: new Date(o.pickupAt).toLocaleTimeString("fr-TN", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" }) })}</span> : null}
                  </p>
                  {o.kind === "takeaway" && (o.customerName || o.customerPhone) ? (
                    <p className="text-sm">{[o.customerName, o.customerPhone].filter(Boolean).join(" · ")}</p>
                  ) : null}
                  <ul className="space-y-0.5 text-sm">
                    {o.items.map((i, idx) => (
                      <li key={idx}>
                        <span className="font-semibold">{i.quantity} ×</span> {i.name}
                        {i.note ? <span className="block text-xs text-amber-700">↳ {i.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                  {o.comments.length > 0 ? (
                    <div className="space-y-1 rounded-md bg-amber-50 p-2 text-sm">
                      <p className="font-semibold">{t("commentsTitle")}</p>
                      {o.comments.map((c) => (
                        <p key={c.id}>“{c.body}”</p>
                      ))}
                    </div>
                  ) : null}
                  {o.note ? <p className="text-sm italic text-muted-foreground">“{o.note}”</p> : null}
                  <p className="text-sm tabular-nums">{t("total")}: <strong>{money(o.totalMillimes)}</strong></p>

                  {canAct ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {o.status === "pending" ? (
                        <>
                          <Button disabled={busy} onClick={() => setStatus(o.id, "accepted")}>{t("actions.accept")}</Button>
                          <Button variant="outline" disabled={busy} onClick={() => setReasonFor({ orderId: o.id, to: "rejected" })}>{t("actions.reject")}</Button>
                        </>
                      ) : null}
                      {o.status === "accepted" ? <Button variant="outline" disabled={busy} onClick={() => setStatus(o.id, "preparing")}>{t("actions.prepare")}</Button> : null}
                      {o.status === "accepted" || o.status === "preparing" ? (
                        <>
                          <Button disabled={busy} onClick={() => setStatus(o.id, "ready")}>{t("actions.ready")}</Button>
                          <Button variant="ghost" disabled={busy} onClick={() => setReasonFor({ orderId: o.id, to: "cancelled" })}>{t("actions.cancel")}</Button>
                        </>
                      ) : null}
                      {o.status === "ready" ? <Button disabled={busy} onClick={() => setStatus(o.id, "served")}>{t("actions.served")}</Button> : null}
                    </div>
                  ) : null}

                  {selfService && o.kind === "takeaway" && o.status === "ready" && o.customerPhone ? (
                    <a
                      href={waLink(t("readyMessage", { seq: o.seq }), o.customerPhone)}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent"
                    >
                      {t("notifyReady")}
                    </a>
                  ) : null}

                  {reasonFor?.orderId === o.id ? (
                    <form
                      className="flex gap-2 pt-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!reason.trim()) return;
                        setStatus(o.id, reasonFor.to, reason.trim());
                        setReasonFor(null);
                        setReason("");
                      }}
                    >
                      <input
                        autoFocus
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={t("reasonPlaceholder")}
                        aria-label={t("reasonLabel")}
                        maxLength={200}
                        className="min-w-0 flex-1 rounded-md border px-3 py-2 text-sm"
                      />
                      <Button type="submit" disabled={busy || !reason.trim()}>{t("confirm")}</Button>
                    </form>
                  ) : null}
                </article>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <TabsView
          board={board}
          tables={tables}
          canAct={canAct}
          busy={busy}
          onClose={(sessionId, method) => act(() => closeTab({ restaurantId, sessionId, method }))}
          onMove={(sessionId, toTableId) => act(() => moveTab({ restaurantId, sessionId, toTableId }))}
          onResolve={(requestId) => act(() => resolveService({ restaurantId, requestId }))}
        />
      )}
    </div>
  );
}

function TabsView({
  board,
  tables,
  canAct,
  busy,
  onClose,
  onMove,
  onResolve,
}: {
  board: Board;
  tables: Props["tables"];
  canAct: boolean;
  busy: boolean;
  onClose: (sessionId: string, method: "cash" | "card" | "other") => void;
  onMove: (sessionId: string, toTableId: string) => void;
  onResolve: (requestId: string) => void;
}) {
  const t = useTranslations("orders");
  if (board.tabs.length === 0) return <p className="py-10 text-center text-muted-foreground">{t("tabsEmpty")}</p>;
  const busyTableIds = new Set(board.tabs.map((x) => x.tableId));
  const free = tables.filter((x) => !busyTableIds.has(x.id));
  const groups = new Map<string, BoardTab[]>();
  for (const tab of board.tabs) {
    const key = tab.area ?? t("noArea");
    groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  return (
    <div className="space-y-6">
      {[...groups.entries()].map(([area, tabs]) => (
        <section key={area} className="space-y-3">
          <h2 className="text-base font-semibold">{t("area")}: {area}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tabs.map((tab) => (
              <TabCard key={tab.id} tab={tab} free={free} canAct={canAct} busy={busy} serverTime={board.serverTime} onClose={onClose} onMove={onMove} onResolve={onResolve} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TabCard({
  tab,
  free,
  canAct,
  busy,
  serverTime,
  onClose,
  onMove,
  onResolve,
}: {
  tab: BoardTab;
  free: Props["tables"];
  canAct: boolean;
  busy: boolean;
  serverTime: string;
  onClose: (sessionId: string, method: "cash" | "card" | "other") => void;
  onMove: (sessionId: string, toTableId: string) => void;
  onResolve: (requestId: string) => void;
}) {
  const t = useTranslations("orders");
  const [mode, setMode] = useState<null | "close" | "move">(null);
  const [method, setMethod] = useState<"cash" | "card" | "other">("cash");
  const [target, setTarget] = useState("");
  return (
    <article className="space-y-3 rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">{t("table", { label: tab.tableLabel })}</h3>
        {tab.stale ? <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{t("stale")}</span> : null}
      </div>
      <p className="text-sm text-muted-foreground">
        {t("tabOrders", { count: tab.orderCount })} · {minutesAgo(tab.openedAt, serverTime)} min
      </p>
      <p className="text-sm">{t("runningTotal")}: <strong className="tabular-nums">{money(tab.totalMillimes)}</strong></p>

      {tab.requests.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm">
          <span>{r.kind === "waiter" ? t("waiterCalled") : t("billRequested")}</span>
          {canAct ? <Button size="sm" variant="outline" disabled={busy} onClick={() => onResolve(r.id)}>{t("resolve")}</Button> : null}
        </div>
      ))}

      {canAct && mode === "close" ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            onClose(tab.id, method);
            setMode(null);
          }}
        >
          <label className="block text-sm">
            {t("method")}
            <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="mt-1 w-full rounded-md border px-2 py-2">
              {(["cash", "card", "other"] as const).map((m) => (
                <option key={m} value={m}>{t(`methods.${m}`)}</option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>{t("confirm")}</Button>
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>×</Button>
          </div>
        </form>
      ) : null}

      {canAct && mode === "move" ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (target) onMove(tab.id, target);
            setMode(null);
          }}
        >
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t("moveTo")} className="min-w-0 flex-1 rounded-md border px-2 py-2">
            <option value="">{t("moveTo")}…</option>
            {free.map((x) => (
              <option key={x.id} value={x.id}>{x.label}{x.area ? ` (${x.area})` : ""}</option>
            ))}
          </select>
          <Button type="submit" disabled={busy || !target}>{t("confirm")}</Button>
        </form>
      ) : null}

      {canAct && mode === null ? (
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => setMode("close")}>{t("closeTab")}</Button>
          <Button variant="outline" disabled={busy || free.length === 0} onClick={() => setMode("move")}>{t("moveTab")}</Button>
        </div>
      ) : null}
    </article>
  );
}

/** Short two-tone beep (Web Audio). */
function beep(ctx: AudioContext) {
  if (ctx.state === "suspended") void ctx.resume();
  for (const [i, freq] of [880, 1175].entries()) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ctx.destination);
    const start = ctx.currentTime + i * 0.25;
    osc.start(start);
    osc.stop(start + 0.2);
  }
}
