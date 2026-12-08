"use client";

import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loose } from "@/lib/i18n-dynamic";
import { ORDER_LIMITS } from "@/lib/order-rules";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { createStaffOrder } from "@/server/actions/team-orders";

export type PickerCategory = { id: string; name: string };
export type PickerItem = {
  id: string;
  categoryId: string;
  name: string;
  /** Indicative price for display; the server recomputes it. Null = not orderable (no price). */
  priceMillimes: number | null;
  available: boolean;
};
type Table = { id: string; label: string; area: string | null };

/**
 * One cart line. Keyed by `key`, not by item: a future option group (sizes, extras)
 * only has to extend the key and add an `options` field.
 */
type Line = { key: string; menuItemId: string; quantity: number; note: string };

const lineKey = (menuItemId: string) => menuItemId;
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Folds accents and case so "creme" finds "Crème brûlée". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** "New order" on the board: a waiter enters an order for a table or a takeaway customer. */
export function NewStaffOrder({
  restaurantId,
  tables,
  categories,
  items,
}: {
  restaurantId: string;
  tables: Table[];
  categories: PickerCategory[];
  items: PickerItem[];
}) {
  const t = useTranslations("team");
  const te = loose(t);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"dine_in" | "takeaway">(tables.length ? "dine_in" : "takeaway");
  const [tableId, setTableId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  // Stable per cart, so a retried submit after a network error cannot create the order twice.
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const visible = useMemo(() => {
    const q = fold(query.trim());
    return items.filter((i) => (q ? fold(i.name).includes(q) : !category || i.categoryId === category));
  }, [items, query, category]);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((sum, l) => sum + (byId.get(l.menuItemId)?.priceMillimes ?? 0) * l.quantity, 0);

  const reset = () => {
    setTableId(null);
    setCustomerName("");
    setCustomerPhone("");
    setNote("");
    setQuery("");
    setLines([]);
    setNoteFor(null);
    setUnavailable(new Set());
    setFieldErrors({});
    setIdempotencyKey(newKey());
  };

  const add = (item: PickerItem) => {
    if (!item.available || item.priceMillimes == null) return;
    setLines((ls) => {
      const key = lineKey(item.id);
      const found = ls.find((l) => l.key === key);
      if (found) return ls.map((l) => (l.key === key ? { ...l, quantity: Math.min(ORDER_LIMITS.maxQuantityPerLine, l.quantity + 1) } : l));
      if (ls.length >= ORDER_LIMITS.maxLinesPerOrder) return ls;
      return [...ls, { key, menuItemId: item.id, quantity: 1, note: "" }];
    });
  };
  const setQty = (key: string, q: number) =>
    setLines((ls) => (q <= 0 ? ls.filter((l) => l.key !== key) : ls.map((l) => (l.key === key ? { ...l, quantity: Math.min(ORDER_LIMITS.maxQuantityPerLine, q) } : l))));

  const ready = lines.length > 0 && (kind === "dine_in" ? !!tableId : customerName.trim().length > 0);

  async function submit() {
    if (!ready || pending) return;
    setPending(true);
    setFieldErrors({});
    try {
      const res = await createStaffOrder({
        restaurantId,
        kind,
        tableId: kind === "dine_in" ? tableId : null,
        customerName: kind === "takeaway" ? customerName : undefined,
        customerPhone: kind === "takeaway" && customerPhone.trim() ? customerPhone : undefined,
        note: note.trim() || undefined,
        lines: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, note: l.note.trim() || undefined })),
        idempotencyKey,
      });
      if (res.ok) {
        toast.success(t("orderSent", { seq: res.seq }));
        reset();
        setOpen(false);
        return;
      }
      if (res.unavailableIds?.length) setUnavailable(new Set(res.unavailableIds));
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      toast.error(te.has(`errors.${res.error}`) ? te(`errors.${res.error}`) : te("errors.generic"));
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setPending(false);
    }
  }

  const areas = useMemo(() => {
    const m = new Map<string, Table[]>();
    for (const tb of tables) m.set(tb.area ?? "", [...(m.get(tb.area ?? "") ?? []), tb]);
    return [...m.entries()];
  }, [tables]);

  return (
    <>
      <Button size="lg" className="min-h-12 text-base font-semibold" onClick={() => setOpen(true)}>
        <Plus className="size-5" aria-hidden /> {t("newOrder")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[95dvh] w-[calc(100vw-1rem)] max-w-6xl flex-col gap-3 overflow-hidden p-3 sm:max-w-6xl sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-xl">{t("newOrder")}</DialogTitle>
            <DialogDescription>{t("newOrderHint")}</DialogDescription>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_360px] lg:overflow-hidden">
            {/* Left: where + what */}
            <div className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto lg:pe-1">
              <div className="inline-flex w-fit rounded-lg border p-0.5" role="radiogroup" aria-label={t("channel")}>
                {(["dine_in", "takeaway"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    disabled={k === "dine_in" && tables.length === 0}
                    onClick={() => setKind(k)}
                    className={cn("min-h-11 rounded-md px-4 text-base disabled:opacity-40", kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
                  >
                    {k === "dine_in" ? t("dineIn") : t("takeaway")}
                  </button>
                ))}
              </div>

              {kind === "dine_in" ? (
                <fieldset className="space-y-2">
                  <legend className="mb-1 text-sm font-semibold">{t("pickTable")}</legend>
                  {areas.map(([area, list]) => (
                    <div key={area || "-"} className="space-y-1">
                      {area ? <p className="text-xs text-muted-foreground">{area}</p> : null}
                      <div className="flex flex-wrap gap-2">
                        {list.map((tb) => (
                          <button
                            key={tb.id}
                            type="button"
                            aria-pressed={tableId === tb.id}
                            onClick={() => setTableId(tb.id)}
                            className={cn(
                              "min-h-12 min-w-14 rounded-lg border-2 px-3 text-lg font-bold",
                              tableId === tb.id ? "border-primary bg-primary text-primary-foreground" : "bg-background",
                            )}
                          >
                            {tb.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </fieldset>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="so-name">{t("customerName")}</Label>
                    <Input id="so-name" className="h-11 text-base" value={customerName} maxLength={80} onChange={(e) => setCustomerName(e.target.value)} aria-invalid={!!fieldErrors.customerName} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="so-phone">{t("customerPhoneOptional")}</Label>
                    <Input id="so-phone" className="h-11 text-base" type="tel" inputMode="tel" dir="ltr" value={customerPhone} maxLength={30} onChange={(e) => setCustomerPhone(e.target.value)} aria-invalid={!!fieldErrors.customerPhone} />
                    {fieldErrors.customerPhone ? <p className="text-sm text-destructive">{t("errors.invalid_phone")}</p> : null}
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input type="search" className="h-11 ps-9 text-base" placeholder={t("searchDishes")} aria-label={t("searchDishes")} value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              {!query.trim() ? (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {[{ id: null as string | null, name: t("allCategories") }, ...categories].map((c) => (
                    <button
                      key={c.id ?? "all"}
                      type="button"
                      aria-pressed={category === c.id}
                      onClick={() => setCategory(c.id)}
                      className={cn("min-h-10 shrink-0 rounded-full border px-4 text-sm", category === c.id ? "border-primary bg-primary/10 font-semibold" : "")}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              ) : null}

              {visible.length === 0 ? <p className="py-6 text-center text-muted-foreground">{t("noDishes")}</p> : null}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {visible.map((i) => {
                  const orderable = i.available && i.priceMillimes != null;
                  const qty = lines.find((l) => l.menuItemId === i.id)?.quantity ?? 0;
                  return (
                    <button
                      key={i.id}
                      type="button"
                      disabled={!orderable}
                      onClick={() => add(i)}
                      className={cn(
                        "relative flex min-h-20 flex-col items-start justify-between rounded-lg border-2 p-2 text-start",
                        qty ? "border-primary bg-primary/5" : "bg-background",
                        !orderable && "opacity-50",
                      )}
                    >
                      <span className="line-clamp-2 text-sm font-semibold">{i.name}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {!i.available ? t("unavailable") : i.priceMillimes != null ? money(i.priceMillimes) : "—"}
                      </span>
                      {qty ? <span className="absolute end-1.5 top-1.5 rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">{qty}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: the order */}
            <section aria-label={t("orderSummary")} className="flex min-h-0 flex-col gap-3 rounded-xl border bg-muted/30 p-3">
              <h3 className="flex items-center justify-between text-base font-semibold">
                {t("orderSummary")} <span className="text-sm text-muted-foreground">{t("itemCount", { count })}</span>
              </h3>
              {lines.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">{t("emptyOrder")}</p> : null}
              <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
                {lines.map((l) => {
                  const item = byId.get(l.menuItemId);
                  const bad = unavailable.has(l.menuItemId);
                  return (
                    <li key={l.key} className={cn("space-y-1 rounded-lg bg-background p-2", bad && "ring-2 ring-destructive")}>
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{item?.name ?? "—"}</span>
                        <Button size="icon" variant="outline" aria-label={t("decrease")} onClick={() => setQty(l.key, l.quantity - 1)}>
                          {l.quantity === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
                        </Button>
                        <span className="w-6 text-center text-base font-bold tabular-nums">{l.quantity}</span>
                        <Button size="icon" variant="outline" aria-label={t("increase")} disabled={l.quantity >= ORDER_LIMITS.maxQuantityPerLine} onClick={() => setQty(l.key, l.quantity + 1)}>
                          <Plus className="size-4" />
                        </Button>
                      </div>
                      {bad ? <p className="text-xs text-destructive">{t("errors.item_unavailable")}</p> : null}
                      {noteFor === l.key || l.note ? (
                        <Input
                          autoFocus={noteFor === l.key}
                          className="h-9 text-sm"
                          placeholder={t("lineNotePlaceholder")}
                          aria-label={t("lineNote")}
                          maxLength={200}
                          value={l.note}
                          onChange={(e) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, note: e.target.value } : x)))}
                        />
                      ) : (
                        <button type="button" className="text-xs text-primary underline" onClick={() => setNoteFor(l.key)}>
                          {t("addLineNote")}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="space-y-1">
                <Label htmlFor="so-note" className="text-sm">{t("orderNote")}</Label>
                <Input id="so-note" className="h-10" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <p className="flex items-center justify-between text-base">
                {t("total")} <strong className="tabular-nums">{money(total)}</strong>
              </p>
              <Button size="lg" className="min-h-12 w-full text-base font-semibold" disabled={!ready || pending} onClick={submit}>
                {kind === "dine_in" && !tableId ? t("pickTableFirst") : t("sendOrder")}
              </Button>
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
