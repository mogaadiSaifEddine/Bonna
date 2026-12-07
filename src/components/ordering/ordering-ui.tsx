"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { OrderingDict } from "@/lib/menu-i18n";
import { money } from "@/lib/money";
import type { ItemPrices } from "@/lib/order-rules";
import { placeOrder } from "@/server/actions/menu-orders";
import { useOrdering } from "./ordering-context";

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/** "Add" button shown on each dish while ordering is open. */
export function AddDishButton({
  menuItemId,
  name,
  prices,
  available,
  labels,
}: {
  menuItemId: string;
  name: string;
  prices: ItemPrices;
  available: boolean;
  labels: OrderingDict;
}) {
  const { state, lines, add, setQuantity } = useOrdering();
  const line = lines.find((l) => l.menuItemId === menuItemId);
  if (!state?.open || !available) return null;
  if (!line) {
    return (
      <button
        type="button"
        onClick={() => add({ menuItemId, name, prices })}
        className="m-btn shrink-0 px-3 py-1.5 text-sm font-medium"
        style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
      >
        + {labels.addToCart}
      </button>
    );
  }
  return (
    <div className="flex shrink-0 items-center gap-2" role="group" aria-label={labels.qty}>
      <button type="button" aria-label="−" onClick={() => setQuantity(menuItemId, line.quantity - 1)} className="m-btn grid size-8 place-items-center">
        <Minus className="size-4" />
      </button>
      <span className="min-w-5 text-center font-semibold tabular-nums">{line.quantity}</span>
      <button type="button" aria-label="+" onClick={() => setQuantity(menuItemId, line.quantity + 1)} className="m-btn grid size-8 place-items-center">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Sticky bar with the running total; opens the cart and checkout. */
export function OrderBar({ labels, locale }: { labels: OrderingDict; locale: string }) {
  const { state, count, total, slug } = useOrdering();
  const [open, setOpen] = useState(false);
  if (!state?.open && count === 0) return null;
  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={count === 0}
          className="m-btn mx-auto flex w-full max-w-md items-center justify-between px-5 py-3 font-semibold shadow-lg disabled:opacity-60"
          style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="size-5" aria-hidden />
            {fill(labels.cartButton, { count, total: money(total) })}
          </span>
        </button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl" data-slug={slug} lang={locale}>
          <CartForm labels={labels} locale={locale} onDone={() => setOpen(false)} />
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
  takeaway_disabled: "closed",
  dine_in_disabled: "closed",
  invalid_table: "invalid_table",
  amount_too_large: "amount",
  empty_cart: "lines",
  too_many_lines: "lines",
  quantity_out_of_range: "lines",
};

function CartForm({ labels, locale, onDone }: { labels: OrderingDict; locale: string; onDone: () => void }) {
  const router = useRouter();
  const { slug, token, state, lines, total, unitPrice, setQuantity, setNote, remove, removeMany, clear } = useOrdering();
  const dineAvailable = !!state?.dineIn && !!token;
  const [kind, setKind] = useState<"dine_in" | "takeaway">(dineAvailable ? "dine_in" : "takeaway");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickup, setPickup] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const effectiveKind = kind === "dine_in" && dineAvailable ? "dine_in" : "takeaway";
  const canSubmit = !!state?.open && lines.length > 0 && !busy && (effectiveKind === "dine_in" || !!state?.takeaway);

  async function submit() {
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      const res = await placeOrder({
        slug,
        kind: effectiveKind,
        token: effectiveKind === "dine_in" ? token : null,
        lines: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, note: l.note || undefined })),
        customerName: effectiveKind === "takeaway" ? name : undefined,
        customerPhone: effectiveKind === "takeaway" ? phone : undefined,
        pickupAt: effectiveKind === "takeaway" && pickup ? new Date(pickup).toISOString() : undefined,
        note: orderNote || undefined,
        locale,
        idempotencyKey: crypto.randomUUID(),
      });
      if (!res.ok) {
        if (res.error === "validation" && res.fieldErrors) {
          setFieldErrors(res.fieldErrors);
          setError(labels.errors.generic);
        } else if (res.error === "item_unavailable" && res.unavailableIds) {
          removeMany(res.unavailableIds);
          setError(labels.errors.unavailable);
        } else {
          setError(labels.errors[ERROR_KEYS[res.error] ?? "generic"]);
        }
        return;
      }
      clear();
      onDone();
      router.push(`/m/${slug}/o/${res.orderId}`);
    } catch {
      setError(labels.errors.generic);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 py-2">
      <SheetHeader className="p-0 text-start">
        <SheetTitle>{labels.cartTitle}</SheetTitle>
        <SheetDescription className="sr-only">{labels.cartTitle}</SheetDescription>
      </SheetHeader>

      {lines.length === 0 ? <p className="m-muted text-sm">{labels.cartEmpty}</p> : null}
      <ul className="space-y-3">
        {lines.map((l) => {
          const unit = unitPrice(l.prices);
          return (
            <li key={l.menuItemId} className="space-y-2 border-b pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{l.name}</p>
                  <p className="text-sm tabular-nums">{unit != null ? money(unit * l.quantity) : "—"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="−" onClick={() => setQuantity(l.menuItemId, l.quantity - 1)} className="m-btn grid size-8 place-items-center">
                    <Minus className="size-4" />
                  </button>
                  <span className="min-w-5 text-center font-semibold tabular-nums" aria-label={labels.qty}>{l.quantity}</span>
                  <button type="button" aria-label="+" onClick={() => setQuantity(l.menuItemId, l.quantity + 1)} className="m-btn grid size-8 place-items-center">
                    <Plus className="size-4" />
                  </button>
                  <button type="button" aria-label={labels.remove} onClick={() => remove(l.menuItemId)} className="m-btn grid size-8 place-items-center">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              <input
                value={l.note}
                onChange={(e) => setNote(l.menuItemId, e.target.value)}
                placeholder={labels.itemNote}
                maxLength={200}
                className="w-full rounded-md border px-3 py-1.5 text-sm"
              />
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between text-lg font-semibold">
        <span>{labels.total}</span>
        <span className="tabular-nums">{money(total)}</span>
      </div>

      {state?.open ? (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">{labels.mode}</legend>
            {dineAvailable ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="mode" checked={effectiveKind === "dine_in"} onChange={() => setKind("dine_in")} />
                {labels.dineIn} · {labels.tableLabel.replace("{label}", state.tableLabel ?? "")}
              </label>
            ) : null}
            {state.takeaway ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="mode" checked={effectiveKind === "takeaway"} onChange={() => setKind("takeaway")} />
                {labels.takeaway}
              </label>
            ) : null}
            {!dineAvailable ? <p className="m-muted text-xs">{labels.scanTable}</p> : null}
          </fieldset>

          {effectiveKind === "takeaway" ? (
            <div className="grid gap-3">
              <label className="grid gap-1 text-sm">
                {labels.name}
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" className="rounded-md border px-3 py-2" />
                {fieldErrors.customerName ? <span className="text-xs text-red-600">{labels.errors.name}</span> : null}
              </label>
              <label className="grid gap-1 text-sm">
                {labels.phone}
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={30} className="rounded-md border px-3 py-2" />
                {fieldErrors.customerPhone ? <span className="text-xs text-red-600">{labels.errors.phone}</span> : null}
              </label>
              <label className="grid gap-1 text-sm">
                {labels.pickup}
                <input type="datetime-local" value={pickup} onChange={(e) => setPickup(e.target.value)} className="rounded-md border px-3 py-2" />
                {fieldErrors.pickupAt ? <span className="text-xs text-red-600">{labels.errors.pickup}</span> : null}
              </label>
            </div>
          ) : null}

          <label className="grid gap-1 text-sm">
            {labels.orderNote}
            <input value={orderNote} onChange={(e) => setOrderNote(e.target.value)} maxLength={300} className="rounded-md border px-3 py-2" />
          </label>

          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}

          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="m-btn w-full px-5 py-3 font-semibold disabled:opacity-50"
            style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}
          >
            {busy ? labels.submitting : labels.submit}
          </button>
        </div>
      ) : (
        <p role="status" className="text-sm font-medium">
          {state?.paused ? labels.paused : labels.closed}
        </p>
      )}
    </div>
  );
}
