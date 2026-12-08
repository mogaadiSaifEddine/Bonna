"use client";

import { useLocale, useTranslations } from "next-intl";
import { loose } from "@/lib/i18n-dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/money";
import { waLink } from "@/lib/whatsapp";
import { BoardAlerts } from "./board-alerts";
import { closeTab, moveTab, resolveService, setOrderStatus } from "@/server/actions/menu-orders";
import type { Board, BoardOrder, BoardTab } from "@/server/menu-orders";
import { OrderPrintMenu, TabPrintButton, useTicketPrint } from "./print-tickets";
import { optionsSummary } from "@/lib/menu-options";

type ActionResult = { ok: true } | { ok: false; error: string };
type Props = {
  restaurantId: string;
  initial: Board;
  tables: { id: string; label: string; area: string | null }[];
  canAct: boolean;
  /** Self-service shop: show the WhatsApp "ready for pickup" prompt on takeaway orders. */
  selfService: boolean;
};

const SOUND_KEY = "bonna-staff-sound";
const DATE_LOCALE: Record<string, string> = { fr: "fr-TN", en: "en-GB", ar: "ar-TN" };
const BOARD_ACTIVE = ["pending", "accepted", "preparing", "ready"] as const;

const minutesAgo = (iso: string, nowIso: string) => Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(iso)) / 60000));
/** Waiting time turns amber at 5 minutes and red at 10, so old orders stand out. */
const ageClass = (mins: number) => (mins >= 10 ? "font-bold text-red-600" : mins >= 5 ? "font-semibold text-amber-600" : "text-muted-foreground");

/** Staff board (orders by status) and tabs view. Polls every 5 s (paused when the tab is hidden). */
export function StaffOrders({ restaurantId, initial, tables, canAct, selfService }: Props) {
  const t = useTranslations("orders");
  const te = loose(useTranslations("orders"));
  const printer = useTicketPrint();
  const locale = useLocale();
  const timeLocale = DATE_LOCALE[locale] ?? "fr-TN";
  const [board, setBoard] = useState<Board>(initial);
  const [view, setView] = useState<"board" | "tabs">("board");
  const [failures, setFailures] = useState(0);
  const [lastOkAt, setLastOkAt] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [reasonFor, setReasonFor] = useState<{ orderId: string; to: "rejected" | "cancelled" } | null>(null);
  const [reason, setReason] = useState("");
  const [announce, setAnnounce] = useState("");
  const [freshComments, setFreshComments] = useState<Set<string>>(() => new Set());
  const seen = useRef<Set<string>>(new Set(initial.orders.filter((o) => o.status === "pending").map((o) => o.id)));
  const knownComments = useRef<Set<string>>(new Set(initial.orders.flatMap((o) => o.comments.map((c) => c.id))));
  const audio = useRef<AudioContext | null>(null);
  const baseTitle = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/board`, { cache: "no-store" });
      if (res.ok) {
        setBoard((await res.json()) as Board);
        setFailures(0);
        setLastOkAt(new Date().toISOString());
      } else {
        setFailures((n) => n + 1);
      }
    } catch {
      setFailures((n) => n + 1);
    }
  }, [restaurantId]);

  // Poll every 5 s; refresh at once when the tab becomes visible or the network comes back.
  useEffect(() => {
    const id = setInterval(refresh, 5000);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [refresh]);

  const offline = failures >= 2;
  const pending = board.orders.filter((o) => o.status === "pending");

  // New pending orders: announce, beep (when sound is on) and show a count in the tab title.
  useEffect(() => {
    if (baseTitle.current === null) baseTitle.current = document.title;
    const fresh = pending.filter((o) => !seen.current.has(o.id));
    if (fresh.length) {
      setAnnounce(t("newOrderAnnounce", { seq: fresh[0].seq }));
      if (audio.current) beep(audio.current);
    }
    pending.forEach((o) => seen.current.add(o.id));
    document.title = pending.length ? `(${pending.length}) ${baseTitle.current}` : baseTitle.current;
  }, [pending, t]);

  // Customer comments that arrive after the page opened are marked NEW.
  useEffect(() => {
    const all = board.orders.flatMap((o) => o.comments.map((c) => c.id));
    const added = all.filter((id) => !knownComments.current.has(id));
    if (added.length) {
      added.forEach((id) => knownComments.current.add(id));
      setFreshComments((s) => new Set([...s, ...added]));
    }
  }, [board]);

  // Repeat the alert every 25 s while orders wait, so a busy room still hears it.
  useEffect(() => {
    if (!soundOn || pending.length === 0) return;
    const id = setInterval(() => {
      if (audio.current) beep(audio.current);
    }, 25000);
    return () => clearInterval(id);
  }, [soundOn, pending.length]);

  // Sound must start from a tap: the banner does it, and so does the first tap anywhere if sound was on before a reload.
  const enableSound = useCallback(() => {
    if (!audio.current) audio.current = new AudioContext();
    if (audio.current.state === "suspended") void audio.current.resume();
    setSoundOn(true);
    try {
      localStorage.setItem(SOUND_KEY, "1");
    } catch {
      /* storage unavailable: sound still works for this session */
    }
  }, []);

  useEffect(() => {
    let wanted = false;
    try {
      wanted = localStorage.getItem(SOUND_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (!wanted || soundOn) return;
    const onTap = () => enableSound();
    window.addEventListener("pointerdown", onTap, { once: true });
    return () => window.removeEventListener("pointerdown", onTap);
  }, [soundOn, enableSound]);

  useEffect(() => () => {
    if (baseTitle.current) document.title = baseTitle.current;
  }, []);

  /** Runs one action for a single order or tab; only that card is disabled while it runs. */
  async function act(id: string, run: () => Promise<ActionResult>) {
    setBusyIds((s) => new Set(s).add(id));
    try {
      const res = await run();
      if (!res.ok) toast.error(te.has(`errors.${res.error}`) ? te(`errors.${res.error}`) : te("errors.generic"));
    } catch {
      toast.error(te("errors.generic"));
    } finally {
      setBusyIds((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      await refresh();
    }
  }

  /** Optimistic: the card moves at once; the next refresh restores the truth if the server refused. */
  const setStatus = (orderId: string, to: Parameters<typeof setOrderStatus>[0]["to"], why?: string) => {
    setBoard((b) => ({
      ...b,
      orders: (BOARD_ACTIVE as readonly string[]).includes(to)
        ? b.orders.map((o) => (o.id === orderId ? { ...o, status: to as BoardOrder["status"] } : o))
        : b.orders.filter((o) => o.id !== orderId),
    }));
    return act(orderId, () => setOrderStatus({ restaurantId, orderId, to, reason: why ?? null }));
  };

  const columns: { key: "pending" | "active" | "ready"; title: string; orders: BoardOrder[] }[] = [
    { key: "pending", title: t("columns.pending"), orders: board.orders.filter((o) => o.status === "pending") },
    { key: "active", title: t("columns.active"), orders: board.orders.filter((o) => o.status === "accepted" || o.status === "preparing") },
    { key: "ready", title: t("columns.ready"), orders: board.orders.filter((o) => o.status === "ready") },
  ];

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>

      {offline ? (
        <div role="alert" className="rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white">
          {t("connectionLost", { time: lastOkAt ? new Date(lastOkAt).toLocaleTimeString(timeLocale, { hour: "2-digit", minute: "2-digit" }) : "—" })}
        </div>
      ) : null}

      <BoardAlerts restaurantId={restaurantId} offline={offline} />

      {!soundOn ? (
        <button type="button" onClick={enableSound} className="min-h-12 w-full rounded-lg bg-red-600 px-4 py-3 text-base font-bold text-white">
          🔔 {t("soundOff")}
        </button>
      ) : null}

      {board.requests.length > 0 ? (
        <section aria-label={t("needsAttention")} className="space-y-2 rounded-xl border-2 border-amber-400 bg-amber-50 p-3">
          <h2 className="text-base font-bold">{t("needsAttention")}</h2>
          {board.requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background px-3 py-2">
              <span className="text-base font-semibold">
                {t("table", { label: r.tableLabel })} · {r.kind === "waiter" ? t("waiterCalled") : t("billRequested")}
              </span>
              {canAct ? (
                <Button size="lg" variant="outline" disabled={busyIds.has(r.id)} onClick={() => act(r.id, () => resolveService({ restaurantId, requestId: r.id }))}>
                  {t("resolve")}
                </Button>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5" role="tablist">
          {(["board", "tabs"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`min-h-11 rounded-md px-4 text-base ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {v === "board" ? t("board") : `${t("tabs")} (${board.tabs.length})`}
              {v === "tabs" && board.requests.length > 0 ? (
                <span className="ms-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{board.requests.length}</span>
              ) : null}
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden className={`size-2 rounded-full ${offline ? "bg-red-500" : "bg-green-500"}`} />
          {offline ? t("offline") : t("live")}
        </span>
        <div className="ms-auto flex items-center gap-2">
          {pending.length ? <span className="text-base font-bold">{t("newOrders", { count: pending.length })}</span> : null}
        </div>
      </div>

      {view === "board" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {columns.map((c) => (
            <section key={c.key} aria-label={c.title} className="space-y-3 rounded-xl border bg-muted/30 p-3">
              <h2 className="flex items-center justify-between text-lg font-semibold">
                {c.title} <span className="text-base text-muted-foreground">{c.orders.length}</span>
              </h2>
              {c.orders.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{t("noOrders")}</p> : null}
              {c.orders.map((o) => {
                const mins = minutesAgo(o.createdAt, board.serverTime);
                const busy = busyIds.has(o.id);
                return (
                  <article
                    key={o.id}
                    className={`space-y-2 rounded-lg border-2 bg-background p-3 text-base ${o.status === "pending" ? "border-red-400 bg-red-50/60" : "border-transparent"}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl font-bold">{t("orderNumber", { seq: o.seq })}</span>
                      <span className={`text-sm ${ageClass(mins)}`}>{t("minutesAgo", { count: mins })}</span>
                    </div>
                    <p className="text-xl font-bold">
                      {o.kind === "dine_in" ? t("table", { label: o.tableLabel ?? "?" }) : t("takeaway")}
                      {o.pickupAt ? (
                        <span className="font-normal text-muted-foreground">
                          {" · "}
                          {t("pickup", { time: new Date(o.pickupAt).toLocaleTimeString(timeLocale, { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" }) })}
                        </span>
                      ) : null}
                    </p>
                    {o.kind === "takeaway" && (o.customerName || o.customerPhone) ? (
                      <p className="text-sm">{[o.customerName, o.customerPhone].filter(Boolean).join(" · ")}</p>
                    ) : null}
                    <ul className="space-y-1 text-base">
                      {o.items.map((i, idx) => (
                        <li key={idx}>
                          <span className="font-bold">{i.quantity} ×</span> {i.name}
                          {i.options?.length ? <span className="block text-sm font-semibold">+ {optionsSummary(i.options)}</span> : null}
                          {i.note ? <span className="block text-sm font-bold text-amber-800">↳ {i.note}</span> : null}
                        </li>
                      ))}
                    </ul>
                    {o.comments.length > 0 ? (
                      <div className="space-y-1 rounded-md bg-amber-50 p-2 text-sm">
                        <p className="font-semibold">{t("commentsTitle")}</p>
                        {o.comments.map((c) => (
                          <p key={c.id} className="flex flex-wrap items-center gap-2">
                            “{c.body}”
                            {freshComments.has(c.id) ? <span className="rounded bg-red-600 px-1.5 text-xs font-bold text-white">{t("newBadge")}</span> : null}
                          </p>
                        ))}
                      </div>
                    ) : null}
                    {o.note ? <p className="text-sm italic text-muted-foreground">“{o.note}”</p> : null}
                    <p className="text-sm tabular-nums">{t("total")}: <strong>{money(o.totalMillimes)}</strong></p>

                    {canAct ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {o.status === "pending" ? (
                          <>
                            <Button size="lg" className="flex-1" disabled={busy} onClick={() => { printer?.onAccepted(o.id); setStatus(o.id, "accepted"); }}>{t("actions.accept")}</Button>
                            <Button size="lg" variant="destructive" disabled={busy} onClick={() => setReasonFor({ orderId: o.id, to: "rejected" })}>{t("actions.reject")}</Button>
                          </>
                        ) : null}
                        {o.status === "accepted" || o.status === "preparing" ? (
                          <>
                            <Button size="lg" className="flex-1" disabled={busy} onClick={() => setStatus(o.id, "ready")}>{t("actions.ready")}</Button>
                            {o.status === "accepted" ? (
                              <Button size="lg" variant="outline" disabled={busy} onClick={() => setStatus(o.id, "preparing")}>{t("actions.prepare")}</Button>
                            ) : null}
                            <Button size="lg" variant="destructive" disabled={busy} onClick={() => setReasonFor({ orderId: o.id, to: "cancelled" })}>{t("actions.cancel")}</Button>
                          </>
                        ) : null}
                        {o.status === "ready" ? (
                          <Button size="lg" className="flex-1" disabled={busy} onClick={() => setStatus(o.id, "served")}>{t("actions.served")}</Button>
                        ) : null}
                      </div>
                    ) : null}

                    <OrderPrintMenu orderId={o.id} seq={o.seq} />

                    {selfService && o.kind === "takeaway" && o.status === "ready" && o.customerPhone ? (
                      <a
                        href={waLink(t("readyMessage", { seq: o.seq }), o.customerPhone)}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex min-h-11 items-center rounded-md border px-3 text-base font-medium hover:bg-accent"
                      >
                        {t("notifyReady")}
                      </a>
                    ) : null}

                    {reasonFor?.orderId === o.id ? (
                      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
                        <p className="text-sm font-semibold">{t("reasonLabel")}</p>
                        <div className="flex flex-wrap gap-2">
                          {(["reasonOutOfStock", "reasonClosed", "reasonBusy"] as const).map((k) => (
                            <Button
                              key={k}
                              size="lg"
                              variant="outline"
                              disabled={busy}
                              onClick={() => {
                                setStatus(o.id, reasonFor.to, t(k));
                                setReasonFor(null);
                                setReason("");
                              }}
                            >
                              {t(k)}
                            </Button>
                          ))}
                        </div>
                        <form
                          className="flex gap-2"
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
                            aria-label={t("reasonFreeText")}
                            maxLength={200}
                            className="min-h-11 min-w-0 flex-1 rounded-md border px-3 py-2 text-base"
                          />
                          <Button type="submit" size="lg" disabled={busy || !reason.trim()}>{t("confirm")}</Button>
                          <Button type="button" size="lg" variant="ghost" onClick={() => { setReasonFor(null); setReason(""); }}>{t("dismiss")}</Button>
                        </form>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </section>
          ))}
        </div>
      ) : (
        <TabsView
          board={board}
          tables={tables}
          canAct={canAct}
          busyIds={busyIds}
          onClose={(sessionId, method) => act(sessionId, () => closeTab({ restaurantId, sessionId, method }))}
          onMove={(sessionId, toTableId) => act(sessionId, () => moveTab({ restaurantId, sessionId, toTableId }))}
        />
      )}
    </div>
  );
}

function TabsView({
  board,
  tables,
  canAct,
  busyIds,
  onClose,
  onMove,
}: {
  board: Board;
  tables: Props["tables"];
  canAct: boolean;
  busyIds: Set<string>;
  onClose: (sessionId: string, method: "cash" | "card" | "other") => void;
  onMove: (sessionId: string, toTableId: string) => void;
}) {
  const t = useTranslations("orders");
  if (board.tabs.length === 0) return <p className="py-10 text-center text-base text-muted-foreground">{t("tabsEmpty")}</p>;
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
          <h2 className="text-lg font-semibold">{t("area")}: {area}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tabs.map((tab) => (
              <TabCard
                key={tab.id}
                tab={tab}
                free={free}
                canAct={canAct}
                busy={busyIds.has(tab.id)}
                serverTime={board.serverTime}
                onClose={onClose}
                onMove={onMove}
              />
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
}: {
  tab: BoardTab;
  free: Props["tables"];
  canAct: boolean;
  busy: boolean;
  serverTime: string;
  onClose: (sessionId: string, method: "cash" | "card" | "other") => void;
  onMove: (sessionId: string, toTableId: string) => void;
}) {
  const t = useTranslations("orders");
  const [mode, setMode] = useState<null | "close" | "move">(null);
  const [method, setMethod] = useState<"cash" | "card" | "other">("cash");
  const [target, setTarget] = useState("");
  const mins = minutesAgo(tab.openedAt, serverTime);
  return (
    <article className="space-y-3 rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold">{t("table", { label: tab.tableLabel })}</h3>
        {tab.stale ? <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{t("stale")}</span> : null}
      </div>
      <p className={`text-sm ${ageClass(mins)}`}>
        {t("tabOrders", { count: tab.orderCount })} · {t("minutesAgo", { count: mins })}
      </p>
      <p className="text-base">{t("runningTotal")}: <strong className="tabular-nums">{money(tab.totalMillimes)}</strong></p>

      {tab.requests.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm">
          <span>{r.kind === "waiter" ? t("waiterCalled") : t("billRequested")}</span>
        </div>
      ))}

      <TabPrintButton sessionId={tab.id} tableLabel={tab.tableLabel} />

      {canAct && mode === "close" ? (
        <div className="space-y-3">
          <p className="text-base font-semibold">
            {t("closeSummary", { table: tab.tableLabel, amount: money(tab.totalMillimes), method: t(`methods.${method}`) })}
          </p>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold">{t("paymentMethod")}</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["cash", "card", "other"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={method === m}
                  onClick={() => setMethod(m)}
                  className={`min-h-12 rounded-lg border-2 px-2 text-base font-semibold ${method === m ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}
                >
                  {t(`methods.${m}`)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-2">
            <Button size="lg" className="flex-1" disabled={busy} onClick={() => { onClose(tab.id, method); setMode(null); }}>{t("confirm")}</Button>
            <Button size="lg" variant="ghost" onClick={() => setMode(null)}>{t("dismiss")}</Button>
          </div>
        </div>
      ) : null}

      {canAct && mode === "move" ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (target) onMove(tab.id, target);
            setMode(null);
          }}
        >
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t("moveTo")} className="min-h-11 min-w-0 flex-1 rounded-md border px-2 py-2 text-base">
            <option value="">{t("moveTo")}…</option>
            {free.map((x) => (
              <option key={x.id} value={x.id}>{x.label}{x.area ? ` (${x.area})` : ""}</option>
            ))}
          </select>
          <Button type="submit" size="lg" disabled={busy || !target}>{t("confirm")}</Button>
          <Button type="button" size="lg" variant="ghost" onClick={() => setMode(null)}>{t("dismiss")}</Button>
        </form>
      ) : null}

      {canAct && mode === null ? (
        <div className="flex gap-2">
          <Button size="lg" className="flex-1" disabled={busy} onClick={() => setMode("close")}>{t("closeTab")}</Button>
          <Button size="lg" variant="outline" disabled={busy || free.length === 0} onClick={() => setMode("move")}>{t("moveTab")}</Button>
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
    gain.gain.value = 0.25;
    osc.connect(gain).connect(ctx.destination);
    const start = ctx.currentTime + i * 0.3;
    osc.start(start);
    osc.stop(start + 0.25);
  }
}
