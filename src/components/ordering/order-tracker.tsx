"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StatusToast } from "./status-toast";
import type { MenuLocale } from "@/i18n/routing";
import type { OrderingDict } from "@/lib/menu-i18n";
import { money } from "@/lib/money";
import { optionsSummary } from "@/lib/menu-options";
import { addOrderComment, requestService } from "@/server/actions/menu-orders";

type Tracked = Awaited<ReturnType<typeof import("@/server/menu-orders").getOrderForDiner>> & object;

const STEPS = ["pending", "accepted", "preparing", "ready", "served"] as const;
const FINAL = ["served", "rejected", "cancelled"];

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/** Short chime via Web Audio; silently does nothing if the browser blocks audio before a tap. */
function playChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1175].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + i * 0.25 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.25 + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.25);
      osc.stop(ctx.currentTime + i * 0.25 + 0.45);
    });
  } catch {
    /* no audio: vibration and the browser notification still alert */
  }
}

/** Live order status (polled) with waiter / bill requests for dine-in orders. */
export function OrderTracker({
  slug,
  locale,
  initial,
  labels,
  colors,
  selfService,
}: {
  slug: string;
  locale: MenuLocale;
  initial: Tracked;
  labels: OrderingDict;
  colors: { primary: string; accent: string };
  selfService: boolean;
}) {
  const [order, setOrder] = useState(initial);
  const [token, setToken] = useState<string | null>(null);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [alertsPermission, setAlertsPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [failures, setFailures] = useState(0);
  const [lastOkAt, setLastOkAt] = useState<string | null>(null);
  const lastStatus = useRef(initial.status);
  const prevPopupStatus = useRef(initial.status);
  const [popup, setPopup] = useState<string | null>(null);
  const closePopup = useCallback(() => setPopup(null), []);
  const [draft, setDraft] = useState("");
  const [commentState, setCommentState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  // Poll until the order is final; pause while the tab is hidden and refresh as soon as it is shown again.
  useEffect(() => {
    // Hydrate the table token and notification permission from the browser after mount (external systems).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(sessionStorage.getItem(`bonna-table:${slug}`));
    if ("Notification" in window) setAlertsPermission(Notification.permission);
    let alive = true;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/m/${slug}/orders/${initial.id}`, { cache: "no-store" });
        const o = r.ok ? ((await r.json()) as Tracked) : null;
        if (!alive) return;
        if (!o) {
          setFailures((n) => n + 1);
          return;
        }
        setFailures(0);
        setLastOkAt(new Date().toISOString());
        // Keep comments the diner just sent until the server copy includes them.
        setOrder((prev) => {
          const serverBodies = new Set(o.comments.map((c) => c.body));
          const pendingLocal = prev.comments.filter((c) => c.id.startsWith("local-") && !serverBodies.has(c.body));
          return { ...o, comments: [...o.comments, ...pendingLocal] };
        });
        if (FINAL.includes(o.status)) clearInterval(id);
      } catch {
        if (alive) setFailures((n) => n + 1);
      }
    };
    const id = setInterval(() => void tick(), 5000);
    const onVisible = () => {
      if (!document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [slug, initial.id]);

  // Popup for every status change while the page is open.
  useEffect(() => {
    if (prevPopupStatus.current === order.status) return;
    prevPopupStatus.current = order.status;
    setPopup(`${fill(labels.orderNumber, { seq: order.seq })} · ${labels.status[order.status as keyof OrderingDict["status"]] ?? order.status}`);
  }, [order.status, order.seq, labels]);

  // Alert the diner once, when the order turns "ready" while the page is open.
  useEffect(() => {
    if (selfService && order.status === "ready" && lastStatus.current !== "ready") {
      if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
      playChime();
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(fill(labels.orderNumber, { seq: order.seq }), {
          body: order.kind === "takeaway" ? labels.readyTakeaway : labels.readyDineIn,
          tag: order.id,
        });
      }
    }
    lastStatus.current = order.status;
  }, [order.status, order.seq, order.kind, order.id, labels, selfService]);

  // The tab title shows the order is ready, even when the diner is on another tab.
  useEffect(() => {
    const base = document.title;
    if (order.status !== "ready") return;
    document.title = `✔ ${fill(labels.orderNumber, { seq: order.seq })} · ${labels.readyTakeaway}`;
    return () => {
      document.title = base;
    };
  }, [order.status, order.seq, labels]);

  async function enableAlerts() {
    if (!("Notification" in window)) return;
    setAlertsPermission(await Notification.requestPermission());
  }

  const final = FINAL.includes(order.status);
  const isReady = order.status === "ready";
  const canRequest = order.kind === "dine_in" && !!token && !final;
  const needsTable = order.kind === "dine_in" && !token && !final;
  const offline = failures >= 2;

  async function sendComment(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setCommentState("sending");
    const res = await addOrderComment({ slug, orderId: order.id, body });
    if (res.ok) {
      setDraft("");
      setCommentState("sent");
      setOrder((o) => ({ ...o, comments: [...o.comments, { id: `local-${Date.now()}`, body, createdAt: new Date().toISOString() }] }));
    } else {
      setCommentState("error");
    }
  }

  async function ask(kind: "waiter" | "bill") {
    if (!token) return;
    setError(null);
    const res = await requestService({ slug, token, kind });
    if (res.ok) setSent((s) => ({ ...s, [kind]: true }));
    else setError(labels.errors.generic);
  }

  const stepIndex = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  const menuHref = `/m/${slug}${locale === "fr" ? "" : `/${locale}`}`;

  return (
    <div className="space-y-6">
      <StatusToast message={popup} onClose={closePopup} closeLabel={labels.closeLabel} />

      <a href={menuHref} className="inline-flex min-h-11 items-center text-base font-semibold underline">
        {labels.backToMenu}
      </a>

      {offline ? (
        <p role="alert" className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900">
          {labels.reconnecting}
          {lastOkAt ? ` · ${fill(labels.updatedAt, { time: new Date(lastOkAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) })}` : ""}
        </p>
      ) : null}

      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xl font-bold">{fill(labels.orderNumber, { seq: order.seq })}</span>
        {order.tableLabel ? <span className="text-base opacity-70">· {fill(labels.tableLabel, { label: order.tableLabel })}</span> : null}
      </div>

      <p aria-live="polite" className="rounded-xl p-4 text-center text-lg font-semibold" style={{ backgroundColor: colors.accent + "22" }}>
        {labels.status[order.status as keyof OrderingDict["status"]] ?? order.status}
      </p>

      {selfService && isReady ? (
        <p className="rounded-xl border-2 p-4 text-center text-lg font-bold" style={{ borderColor: colors.primary }}>
          {order.kind === "takeaway" ? labels.readyTakeaway : labels.readyDineIn}
        </p>
      ) : null}

      {selfService && !final && alertsPermission === "default" ? (
        <button type="button" onClick={enableAlerts} className="min-h-12 w-full rounded-lg border px-3 py-3 text-base font-medium">
          {labels.enableAlerts}
        </button>
      ) : null}
      {selfService && alertsPermission === "granted" ? <p className="text-center text-sm opacity-70">{labels.alertsOn}</p> : null}

      {order.status === "rejected" && order.rejectReason ? <p className="text-base">{fill(labels.reason, { reason: order.rejectReason })}</p> : null}
      {order.status === "cancelled" && order.cancelReason ? <p className="text-base">{fill(labels.reason, { reason: order.cancelReason })}</p> : null}

      {!final ? (
        <ol className="grid grid-cols-5 gap-1 text-center text-xs">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === stepIndex ? "step" : undefined} className="space-y-1">
              <span
                className="mx-auto block h-2 rounded-full"
                style={{ backgroundColor: i <= stepIndex ? colors.primary : "#e5e7eb" }}
              />
              <span className={i === stepIndex ? "font-bold" : "opacity-60"}>{labels.status[s]}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <section aria-label={labels.cartTitle} className="space-y-2">
        <ul className="divide-y text-base">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-3 py-2">
              <span>
                {i.quantity} × {i.name}
                {i.options?.length ? <span className="block text-sm opacity-80">+ {optionsSummary(i.options)}</span> : null}
                {i.note ? <span className="block text-sm font-medium opacity-80">{i.note}</span> : null}
              </span>
              <span className="tabular-nums"><bdi dir="ltr">{money(i.priceMillimes * i.quantity)}</bdi></span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between text-lg font-semibold">
          <span>{labels.total}</span>
          <span className="tabular-nums"><bdi dir="ltr">{money(order.totalMillimes)}</bdi></span>
        </div>
      </section>

      {needsTable ? <p className="rounded-lg bg-black/5 px-3 py-3 text-base">{labels.scanTable}</p> : null}

      {!final || order.comments.length > 0 ? (
        <section aria-label={labels.commentsTitle} className="space-y-2">
          <h2 className="text-base font-semibold">{labels.commentsTitle}</h2>
          {order.comments.length > 0 ? (
            <ul className="space-y-1 text-base">
              {order.comments.map((c) => (
                <li key={c.id} className="rounded-md bg-black/5 px-3 py-2">{c.body}</li>
              ))}
            </ul>
          ) : null}
          {!final ? (
            <form onSubmit={sendComment} className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setCommentState("idle");
                }}
                maxLength={300}
                placeholder={labels.commentPlaceholder}
                aria-label={labels.commentsTitle}
                className="min-h-11 min-w-0 flex-1 rounded-md border px-3 py-2 text-base"
              />
              <button
                type="submit"
                disabled={!draft.trim() || commentState === "sending"}
                className="min-h-11 rounded-md border px-4 text-base font-medium disabled:opacity-60"
              >
                {commentState === "sending" ? labels.submitting : labels.commentSend}
              </button>
            </form>
          ) : null}
          <div role="status" className="text-sm">
            {commentState === "sent" ? <p className="opacity-80">{labels.commentAdded}</p> : null}
            {commentState === "error" ? <p className="text-red-600">{labels.errors.generic}</p> : null}
          </div>
        </section>
      ) : null}

      {canRequest ? (
        <div className="grid grid-cols-2 gap-3">
          {(["waiter", "bill"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={sent[kind]}
              onClick={() => ask(kind)}
              className="min-h-12 rounded-lg border px-3 py-3 text-base font-medium disabled:opacity-60"
            >
              {sent[kind] ? labels.requested : kind === "waiter" ? labels.callWaiter : labels.askBill}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p role="alert" className="text-base text-red-600">{error}</p> : null}

      <a href={menuHref} className="flex min-h-12 items-center justify-center rounded-lg border text-base font-semibold">
        {labels.orderMore}
      </a>
    </div>
  );
}
