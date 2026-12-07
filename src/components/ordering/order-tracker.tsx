"use client";

import { useEffect, useState } from "react";
import type { MenuLocale } from "@/i18n/routing";
import type { OrderingDict } from "@/lib/menu-i18n";
import { money } from "@/lib/money";
import { requestService } from "@/server/actions/menu-orders";

type Tracked = Awaited<ReturnType<typeof import("@/server/menu-orders").getOrderForDiner>> & object;

const STEPS = ["pending", "accepted", "preparing", "ready", "served"] as const;
const FINAL = ["served", "rejected", "cancelled"];

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/** Live order status (polled) with waiter / bill requests for dine-in orders. */
export function OrderTracker({
  slug,
  locale,
  initial,
  labels,
  colors,
}: {
  slug: string;
  locale: MenuLocale;
  initial: Tracked;
  labels: OrderingDict;
  colors: { primary: string; accent: string };
}) {
  const [order, setOrder] = useState(initial);
  const [token, setToken] = useState<string | null>(null);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Hydrate the table token from browser storage after mount (external system).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(sessionStorage.getItem(`bonna-table:${slug}`));
    let alive = true;
    const tick = () =>
      fetch(`/api/m/${slug}/orders/${initial.id}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((o) => alive && o && setOrder(o))
        .catch(() => {});
    const id = setInterval(tick, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [slug, initial.id]);

  const final = FINAL.includes(order.status);
  const canRequest = order.kind === "dine_in" && !!token && !final;

  async function ask(kind: "waiter" | "bill") {
    if (!token) return;
    setError(null);
    const res = await requestService({ slug, token, kind });
    if (res.ok) setSent((s) => ({ ...s, [kind]: true }));
    else setError(labels.errors.generic);
  }

  const stepIndex = STEPS.indexOf(order.status as (typeof STEPS)[number]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-lg font-semibold">{fill(labels.orderNumber, { seq: order.seq })}</span>
        {order.tableLabel ? <span className="text-sm opacity-70">· {fill(labels.tableLabel, { label: order.tableLabel })}</span> : null}
      </div>

      <p role="status" aria-live="polite" className="rounded-xl p-4 text-center font-semibold" style={{ backgroundColor: colors.accent + "22" }}>
        {labels.status[order.status as keyof OrderingDict["status"]] ?? order.status}
      </p>

      {order.status === "rejected" && order.rejectReason ? <p className="text-sm">{fill(labels.reason, { reason: order.rejectReason })}</p> : null}
      {order.status === "cancelled" && order.cancelReason ? <p className="text-sm">{fill(labels.reason, { reason: order.cancelReason })}</p> : null}

      {!final ? (
        <ol className="grid grid-cols-5 gap-1 text-center text-[11px]">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === stepIndex ? "step" : undefined} className="space-y-1">
              <span
                className="mx-auto block h-1.5 rounded-full"
                style={{ backgroundColor: i <= stepIndex ? colors.primary : "#e5e7eb" }}
              />
              <span className={i === stepIndex ? "font-semibold" : "opacity-60"}>{labels.status[s]}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <section aria-label={labels.cartTitle} className="space-y-2">
        <ul className="divide-y text-sm">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-3 py-2">
              <span>
                {i.quantity} × {i.name}
                {i.note ? <span className="block text-xs opacity-70">{i.note}</span> : null}
              </span>
              <span className="tabular-nums">{money(i.priceMillimes * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between font-semibold">
          <span>{labels.total}</span>
          <span className="tabular-nums">{money(order.totalMillimes)}</span>
        </div>
      </section>

      {canRequest ? (
        <div className="grid grid-cols-2 gap-3">
          {(["waiter", "bill"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={sent[kind]}
              onClick={() => ask(kind)}
              className="rounded-lg border px-3 py-3 text-sm font-medium disabled:opacity-60"
            >
              {sent[kind] ? labels.requested : kind === "waiter" ? labels.callWaiter : labels.askBill}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}

      <a href={`/m/${slug}${locale === "fr" ? "" : `/${locale}`}`} className="block text-center text-sm underline">
        {labels.back}
      </a>
    </div>
  );
}
