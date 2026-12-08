"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { OptionsDict, OrderingDict } from "@/lib/menu-i18n";
import type { PublicOptionGroup } from "@/lib/menu-options";
import { money } from "@/lib/money";
import type { ItemPrices } from "@/lib/order-rules";
import { readMyOrderIds, rememberOrder } from "@/lib/my-orders";
import { placeOrder } from "@/server/actions/menu-orders";
import { useOrdering, type CartLine } from "./ordering-context";
import { StatusToast } from "./status-toast";
import { menuThemeVars, OptionsSheet } from "./options-sheet";
import { SuggestionPrompt } from "./suggestion-prompt";

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
const vibrate = (ms: number) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
};

/** "Add" button shown on each dish while ordering is open. Items with options open a selection sheet. */
export function AddDishButton({
  menuItemId,
  name,
  prices,
  available,
  labels,
  optionGroups = [],
  optLabels,
}: {
  menuItemId: string;
  name: string;
  prices: ItemPrices;
  available: boolean;
  labels: OrderingDict;
  optionGroups?: PublicOptionGroup[];
  optLabels?: OptionsDict;
}) {
  const { state, lines, add, setQuantity, announceAdded } = useOrdering();
  const [choosing, setChoosing] = useState(false);
  // Plain items have one line keyed by the item id; items with options may have several.
  const line = lines.find((l) => l.key === menuItemId);
  if (!state?.open || !available) return null;
  if (optionGroups.length > 0 && optLabels) {
    const inCart = lines.filter((l) => l.menuItemId === menuItemId).reduce((n, l) => n + l.quantity, 0);
    return (
      <div className="flex shrink-0 items-center gap-2">
        {inCart > 0 ? <span className="text-sm font-semibold tabular-nums">{fill(optLabels.inCart, { count: inCart })}</span> : null}
        <button
          type="button"
          onClick={() => setChoosing(true)}
          aria-haspopup="dialog"
          className="m-btn min-h-11 shrink-0 px-4 py-2.5 text-base font-medium"
          style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
        >
          + {labels.addToCart}
        </button>
        {choosing ? (
          <OptionsSheet
            item={{ menuItemId, name, prices, optionGroups }}
            open
            onOpenChange={setChoosing}
            labels={labels}
            optLabels={optLabels}
            onAdded={() => announceAdded(menuItemId)}
          />
        ) : null}
      </div>
    );
  }
  if (!line) {
    return (
      <button
        type="button"
        onClick={() => {
          add({ menuItemId, name, prices });
          announceAdded(menuItemId);
          vibrate(10);
        }}
        className="m-btn min-h-11 shrink-0 px-4 py-2.5 text-base font-medium"
        style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
      >
        + {labels.addToCart}
      </button>
    );
  }
  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label={labels.qty}>
      <button type="button" aria-label={labels.decrease} onClick={() => setQuantity(menuItemId, line.quantity - 1)} className="m-btn grid size-11 place-items-center">
        <Minus className="size-5" />
      </button>
      <span className="min-w-6 text-center text-base font-semibold tabular-nums">{line.quantity}</span>
      <button type="button" aria-label={labels.increase} onClick={() => setQuantity(menuItemId, line.quantity + 1)} className="m-btn grid size-11 place-items-center">
        <Plus className="size-5" />
      </button>
    </div>
  );
}

/** Sticky bar with the running total; opens the cart. Shows why ordering is off when the cart is empty. */
export function OrderBar({ labels, locale, optLabels }: { labels: OrderingDict; locale: string; optLabels?: OptionsDict }) {
  const { state, count, total, slug } = useOrdering();
  const [open, setOpen] = useState(false);
  if (!state) return null;
  if (!state.open && count === 0) {
    return (
      <div role="status" className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p className="mx-auto max-w-md rounded-full bg-black/80 px-5 py-3 text-center text-base font-semibold text-white">
          {state.paused ? labels.paused : labels.closed}
        </p>
      </div>
    );
  }
  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {optLabels ? <SuggestionPrompt labels={labels} optLabels={optLabels} /> : null}
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={count === 0}
          className="m-btn mx-auto flex min-h-12 w-full max-w-md items-center justify-between px-5 py-3 text-base font-semibold shadow-lg disabled:opacity-60"
          style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="size-5" aria-hidden />
            {fill(labels.cartButton, { count, total: money(total) })}
          </span>
        </button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl" data-slug={slug} lang={locale} style={open ? menuThemeVars() : undefined}>
          <CartForm labels={labels} locale={locale} optLabels={optLabels} onDone={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

const ERROR_KEYS: Record<string, keyof OrderingDict["errors"]> = {
  validation: "generic",
  rate_limited: "rateLimited",
  item_unavailable: "unavailable",
  paused: "paused",
  ordering_disabled: "closed",
  ordering_unavailable: "closed",
  takeaway_disabled: "noTakeaway",
  dine_in_disabled: "noDineIn",
  invalid_table: "invalid_table",
  amount_too_large: "amount",
  empty_cart: "lines",
  too_many_lines: "lines",
  quantity_out_of_range: "lines",
};

/** Local time as the value a datetime-local input expects ("YYYY-MM-DDTHH:mm"). */
function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function CartForm({ labels, locale, optLabels, onDone }: { labels: OrderingDict; locale: string; optLabels?: OptionsDict; onDone: () => void }) {
  const router = useRouter();
  const { slug, token, state, lines, total, lineUnit, setQuantity, setNote, remove, removeMany, clear, add } = useOrdering();
  const dineAvailable = !!state?.dineIn && !!token;
  const [kind, setKind] = useState<"dine_in" | "takeaway">(dineAvailable ? "dine_in" : "takeaway");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickup, setPickup] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<CartLine | null>(null);
  // One key per cart attempt: a retry after a lost response returns the same order instead of a duplicate.
  const idempotency = useRef<string | null>(null);

  const effectiveKind = kind === "dine_in" && dineAvailable ? "dine_in" : "takeaway";
  const noModeAvailable = !!state && !state.takeaway && !dineAvailable;
  const canSubmit = !!state?.open && lines.length > 0 && !busy && !noModeAvailable && (effectiveKind === "dine_in" || !!state?.takeaway);

  // The undo offer disappears after five seconds.
  useEffect(() => {
    if (!removed) return;
    const id = setTimeout(() => setRemoved(null), 5000);
    return () => clearTimeout(id);
  }, [removed]);

  function removeLine(l: CartLine) {
    setRemoved(l);
    remove(l.key);
  }

  function undoRemove() {
    if (!removed) return;
    add({ menuItemId: removed.menuItemId, name: removed.name, prices: removed.prices, options: removed.options }, removed.quantity);
    if (removed.note) setNote(removed.key, removed.note);
    setRemoved(null);
  }

  async function submit() {
    setError(null);
    setFieldErrors({});
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setError(labels.errors.offline);
      return;
    }
    idempotency.current ??= crypto.randomUUID();
    setBusy(true);
    try {
      const res = await placeOrder({
        slug,
        kind: effectiveKind,
        token: effectiveKind === "dine_in" ? token : null,
        lines: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, note: l.note || undefined, optionIds: l.options.map((o) => o.id) })),
        customerName: effectiveKind === "takeaway" ? name : undefined,
        customerPhone: effectiveKind === "takeaway" ? phone : undefined,
        pickupAt: effectiveKind === "takeaway" && pickup ? new Date(pickup).toISOString() : undefined,
        note: orderNote || undefined,
        locale,
        idempotencyKey: idempotency.current,
      });
      if (!res.ok) {
        if (res.error === "validation" && res.fieldErrors) {
          setFieldErrors(res.fieldErrors);
          setError(labels.errors.generic);
          const first = Object.keys(res.fieldErrors)[0];
          setTimeout(() => document.getElementById(`field-${first}`)?.focus(), 0);
        } else if (res.error === "item_unavailable" && res.unavailableIds) {
          removeMany(res.unavailableIds);
          setError(labels.errors.unavailable);
        } else if (res.error === "options_changed" && res.unavailableIds) {
          // The menu's options changed since the cart was built: drop those lines, the diner picks again.
          removeMany(res.unavailableIds);
          setError(optLabels?.optionsChanged ?? labels.errors.unavailable);
        } else {
          setError(labels.errors[ERROR_KEYS[res.error] ?? "generic"]);
        }
        return;
      }
      idempotency.current = null;
      rememberOrder(slug, res.orderId);
      clear();
      onDone();
      router.push(`/m/${slug}/o/${res.orderId}`);
    } catch {
      setError(navigator.onLine === false ? labels.errors.offline : labels.errors.generic);
    } finally {
      setBusy(false);
    }
  }

  const now = new Date();
  const prep = state?.prepMinutes ?? 15;
  const quickTimes = [prep, prep + 15, prep + 30];
  const field = (id: string) => (fieldErrors[id] ? { id: `field-${id}`, "aria-invalid": true as const } : { id: `field-${id}` });

  return (
    <div className="space-y-5 py-2">
      <SheetHeader className="p-0 text-start">
        <SheetTitle>{labels.cartTitle}</SheetTitle>
        <SheetDescription className="sr-only">{labels.cartTitle}</SheetDescription>
      </SheetHeader>

      {removed ? (
        <p role="status" className="flex items-center justify-between gap-3 rounded-md bg-black/5 px-3 py-2 text-sm">
          {fill(labels.removedLine, { name: removed.name })}
          <button type="button" onClick={undoRemove} className="min-h-11 px-3 font-semibold underline">
            {labels.undo}
          </button>
        </p>
      ) : null}

      {lines.length === 0 ? <p className="m-muted text-base">{labels.cartEmpty}</p> : null}
      <ul className="space-y-3">
        {lines.map((l) => {
          const unit = lineUnit(l);
          return (
            <li key={l.key} className="space-y-2 border-b pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-medium">{l.name}</p>
                  {l.options.length ? <p className="text-sm opacity-80">{l.options.map((o) => o.name).join(", ")}</p> : null}
                  <p className="text-sm tabular-nums">{unit != null ? <bdi dir="ltr">{money(unit * l.quantity)}</bdi> : labels.noPrice}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label={labels.decrease} onClick={() => setQuantity(l.key, l.quantity - 1)} className="m-btn grid size-11 place-items-center">
                    <Minus className="size-5" />
                  </button>
                  <span className="min-w-6 text-center text-base font-semibold tabular-nums" aria-label={labels.qty}>{l.quantity}</span>
                  <button type="button" aria-label={labels.increase} onClick={() => setQuantity(l.key, l.quantity + 1)} className="m-btn grid size-11 place-items-center">
                    <Plus className="size-5" />
                  </button>
                  <button type="button" aria-label={labels.remove} onClick={() => removeLine(l)} className="m-btn grid size-11 place-items-center">
                    <Trash2 className="size-5" />
                  </button>
                </div>
              </div>
              <input
                value={l.note}
                onChange={(e) => setNote(l.key, e.target.value)}
                placeholder={labels.itemNote}
                aria-label={`${l.name} — ${labels.itemNote}`}
                maxLength={200}
                className="min-h-11 w-full rounded-md border px-3 py-2 text-base"
              />
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between text-lg font-semibold">
        <span>{labels.total}</span>
        <span className="tabular-nums"><bdi dir="ltr">{money(total)}</bdi></span>
      </div>

      {noModeAvailable ? (
        <p role="alert" className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-base font-semibold text-amber-900">
          {labels.errors.noDineIn}
        </p>
      ) : null}

      {state?.open ? (
        <div className="space-y-4">
          {!noModeAvailable ? (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-base font-semibold">{labels.mode}</legend>
              {dineAvailable ? (
                <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 px-3 text-base ${effectiveKind === "dine_in" ? "border-primary" : ""}`}>
                  <input type="radio" className="size-5" name="mode" checked={effectiveKind === "dine_in"} onChange={() => setKind("dine_in")} />
                  {labels.dineIn} · {labels.tableLabel.replace("{label}", state.tableLabel ?? "")}
                </label>
              ) : null}
              {state.takeaway ? (
                <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 px-3 text-base ${effectiveKind === "takeaway" ? "border-primary" : ""}`}>
                  <input type="radio" className="size-5" name="mode" checked={effectiveKind === "takeaway"} onChange={() => setKind("takeaway")} />
                  {labels.takeaway}
                </label>
              ) : null}
              {!dineAvailable ? <p className="m-muted text-sm">{labels.scanTable}</p> : null}
            </fieldset>
          ) : null}

          {effectiveKind === "takeaway" && state.takeaway ? (
            <div className="grid gap-3">
              <label className="grid gap-1 text-base">
                <span>{labels.name} <span aria-hidden className="text-red-600">*</span></span>
                <input {...field("customerName")} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required className="min-h-11 rounded-md border px-3 py-2 text-base" />
                {fieldErrors.customerName ? <span className="text-sm text-red-600">{labels.errors.name}</span> : null}
              </label>
              <label className="grid gap-1 text-base">
                <span>{labels.phone} <span aria-hidden className="text-red-600">*</span></span>
                <input {...field("customerPhone")} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={30} required className="min-h-11 rounded-md border px-3 py-2 text-base" />
                {fieldErrors.customerPhone ? <span className="text-sm text-red-600">{labels.errors.phone}</span> : null}
              </label>
              <div className="grid gap-2">
                <span className="text-base">{labels.pickup}</span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={pickup === ""} onClick={() => setPickup("")} className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${pickup === "" ? "border-primary" : ""}`}>
                    {labels.asapLabel}
                  </button>
                  {quickTimes.map((m) => {
                    const value = toLocalInput(new Date(now.getTime() + m * 60000));
                    return (
                      <button key={m} type="button" aria-pressed={pickup === value} onClick={() => setPickup(value)} className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${pickup === value ? "border-primary" : ""}`}>
                        {fill(labels.inMinutes, { min: m })}
                      </button>
                    );
                  })}
                </div>
                <input {...field("pickupAt")} type="datetime-local" min={toLocalInput(now)} value={pickup} onChange={(e) => setPickup(e.target.value)} className="min-h-11 rounded-md border px-3 py-2 text-base" />
                {fieldErrors.pickupAt ? <span className="text-sm text-red-600">{labels.errors.pickup}</span> : null}
              </div>
            </div>
          ) : null}

          <label className="grid gap-1 text-base">
            {labels.orderNote}
            <input value={orderNote} onChange={(e) => setOrderNote(e.target.value)} maxLength={300} className="min-h-11 rounded-md border px-3 py-2 text-base" />
          </label>

          {error ? <p role="alert" className="text-base font-medium text-red-600">{error}</p> : null}

          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="m-btn min-h-12 w-full px-5 py-3 text-base font-semibold disabled:opacity-50"
            style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
          >
            {busy ? labels.submitting : labels.submit}
          </button>
        </div>
      ) : (
        <p className="text-base font-medium">
          {state?.paused ? labels.paused : labels.closed}
        </p>
      )}
    </div>
  );
}

type MyOrderView = {
  id: string;
  seq: number;
  kind: "dine_in" | "takeaway";
  status: keyof OrderingDict["status"];
  totalMillimes: number;
  tableLabel: string | null;
};

const FINAL_STATUSES = ["served", "rejected", "cancelled"];

/** Every order placed from this device on this restaurant, with its live status. Stops polling once every order is final. */
export function MyOrders({ slug, labels }: { slug: string; labels: OrderingDict }) {
  const [orders, setOrders] = useState<MyOrderView[]>([]);
  const [popup, setPopup] = useState<string | null>(null);
  const closePopup = useCallback(() => setPopup(null), []);
  const lastSeen = useRef(new Map<string, string>());

  useEffect(() => {
    let alive = true;
    const known = new Map<string, MyOrderView>();

    const load = async () => {
      if (document.hidden) return;
      const ids = readMyOrderIds(slug);
      if (ids.length === 0) return;
      // Final orders never change: fetch only the ones still moving.
      const toFetch = ids.filter((id) => !known.has(id) || !FINAL_STATUSES.includes(known.get(id)!.status));
      const rows = await Promise.all(
        toFetch.map((id) =>
          fetch(`/api/m/${slug}/orders/${id}`, { cache: "no-store" })
            .then((r) => (r.ok ? (r.json() as Promise<MyOrderView>) : null))
            .catch(() => null),
        ),
      );
      if (!alive) return;
      let changed: string | null = null;
      for (const o of rows) {
        if (!o) continue;
        const before = lastSeen.current.get(o.id);
        if (before !== undefined && before !== o.status) changed = `${fill(labels.orderNumber, { seq: o.seq })} · ${labels.status[o.status]}`;
        lastSeen.current.set(o.id, o.status);
        known.set(o.id, o);
      }
      setOrders(ids.map((id) => known.get(id)).filter((o): o is MyOrderView => !!o));
      if (changed) setPopup(changed);
      if (ids.every((id) => known.has(id) && FINAL_STATUSES.includes(known.get(id)!.status))) clearInterval(timer);
    };

    void load();
    const timer = setInterval(() => void load(), 15_000);
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [slug, labels]);

  if (orders.length === 0) return null;
  return (
    <section className="mx-auto w-full max-w-md space-y-2 px-4 pt-4" aria-label={labels.myOrders}>
      <StatusToast message={popup} onClose={closePopup} closeLabel={labels.closeLabel} />
      <h2 className="text-base font-semibold">{labels.myOrders}</h2>
      <ul className="space-y-2">
        {orders.map((o) => (
          <li key={o.id}>
            <a href={`/m/${slug}/o/${o.id}`} className="flex min-h-12 items-center justify-between gap-3 rounded-md border px-3 py-2 text-base">
              <span className="font-medium">{fill(labels.orderNumber, { seq: o.seq })}</span>
              <span className="m-muted">{labels.status[o.status]}</span>
              <span className="tabular-nums"><bdi dir="ltr">{money(o.totalMillimes)}</bdi></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
