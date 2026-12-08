"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isValidTableToken, resolveItemPrice, tunisMinutes, type ItemPrices, type TimeWindow } from "@/lib/order-rules";
import { cartLineKey, type PublicOptionGroup } from "@/lib/menu-options";

export type CartOption = { id: string; name: string; priceDeltaMillimes: number };
/** `key` identifies the line: the same item with different options is a separate line. */
export type CartLine = { key: string; menuItemId: string; name: string; prices: ItemPrices; options: CartOption[]; quantity: number; note: string };

/** What the menu needs to add an item from anywhere (dish row, suggestion prompt). */
export type OrderableItem = { menuItemId: string; name: string; prices: ItemPrices; optionGroups: PublicOptionGroup[] };
/** "Often ordered with": source item id → suggested ids, plus the suggested items themselves. */
export type Suggestions = { map: Record<string, string[]>; items: Record<string, OrderableItem> };

export type OrderingState = {
  open: boolean;
  paused: boolean;
  enabled: boolean;
  dineIn: boolean;
  takeaway: boolean;
  tableLabel: string | null;
  requireAcceptance: boolean;
  selfService: boolean;
  prepMinutes: number;
};

type Ctx = {
  slug: string;
  timePrices: boolean;
  windows: { lunch: TimeWindow; dinner: TimeWindow };
  token: string | null;
  state: OrderingState | null;
  lines: CartLine[];
  count: number;
  total: number;
  unitPrice: (prices: ItemPrices) => number | null;
  /** Unit price of a cart line (item price + option deltas), null when the item has no price. */
  lineUnit: (line: Pick<CartLine, "prices" | "options">) => number | null;
  add: (item: { menuItemId: string; name: string; prices: ItemPrices; options?: CartOption[] }, quantity?: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  setNote: (key: string, note: string) => void;
  remove: (key: string) => void;
  /** Removes every line of these menu item ids. */
  removeMany: (menuItemIds: string[]) => void;
  clear: () => void;
  suggestions: Suggestions;
  /** Last item the diner added from the menu (drives the add-on prompt); `n` changes on every add. */
  lastAdded: { menuItemId: string; n: number } | null;
  announceAdded: (menuItemId: string) => void;
};

const OrderingCtx = createContext<Ctx | null>(null);

export const useOrdering = () => {
  const c = useContext(OrderingCtx);
  if (!c) throw new Error("useOrdering must be used inside OrderingProvider");
  return c;
};

const cartKey = (slug: string) => `bonna-cart:${slug}`;
const NO_SUGGESTIONS: Suggestions = { map: {}, items: {} };
const sumDeltas = (options: CartOption[] | undefined) => (options ?? []).reduce((s, o) => s + o.priceDeltaMillimes, 0);

/** Saved carts from before options existed have no key/options: upgrade them in place. */
function upgradeLines(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l): l is CartLine => !!l && typeof l === "object" && typeof (l as CartLine).menuItemId === "string")
    .map((l) => {
      const options = Array.isArray(l.options) ? l.options : [];
      return { ...l, options, key: l.key ?? cartLineKey(l.menuItemId, options.map((o) => o.id)) };
    });
}
const tableKey = (slug: string) => `bonna-table:${slug}`;

/**
 * Cart and table state for the public menu. The menu page is statically cached, so
 * everything personal (cart, table token, live ordering state) is read on the client.
 */
export function OrderingProvider({
  slug,
  timePrices,
  windows,
  suggestions = NO_SUGGESTIONS,
  children,
}: {
  slug: string;
  timePrices: boolean;
  windows: { lunch: TimeWindow; dinner: TimeWindow };
  suggestions?: Suggestions;
  children: ReactNode;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<OrderingState | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [lastAdded, setLastAdded] = useState<{ menuItemId: string; n: number } | null>(null);

  // Hydrate from the URL (?t=TOKEN, saved for the session) and from the saved cart.
  useEffect(() => {
    const fromUrl = new URL(window.location.href).searchParams.get("t");
    const t = fromUrl && isValidTableToken(fromUrl) ? fromUrl : sessionStorage.getItem(tableKey(slug));
    if (fromUrl && isValidTableToken(fromUrl)) sessionStorage.setItem(tableKey(slug), fromUrl);
    // Hydrate from browser storage after mount (external system), not during SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(t && isValidTableToken(t) ? t : null);
    try {
      const raw = localStorage.getItem(cartKey(slug));
      if (raw) setLines(upgradeLines(JSON.parse(raw)));
    } catch {
      /* corrupt cart: start empty */
    }
    setReady(true);
  }, [slug]);

  useEffect(() => {
    if (ready) localStorage.setItem(cartKey(slug), JSON.stringify(lines));
  }, [lines, ready, slug]);

  // Live ordering state (open / paused / table label), refreshed every minute.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const load = () =>
      fetch(`/api/m/${slug}/ordering${token ? `?t=${token}` : ""}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((s) => alive && s && setState(s as OrderingState))
        .catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [slug, token, ready]);

  const unitPrice = useCallback(
    (prices: ItemPrices) => resolveItemPrice(prices, windows, { timePrices, nowMin: tunisMinutes() }),
    [windows, timePrices],
  );

  const lineUnit = useCallback(
    (l: Pick<CartLine, "prices" | "options">) => {
      const base = resolveItemPrice(l.prices, windows, { timePrices, nowMin: tunisMinutes() });
      return base == null ? null : base + sumDeltas(l.options);
    },
    [windows, timePrices],
  );

  const add = useCallback((item: { menuItemId: string; name: string; prices: ItemPrices; options?: CartOption[] }, quantity = 1) => {
    const options = item.options ?? [];
    const key = cartLineKey(item.menuItemId, options.map((o) => o.id));
    setLines((prev) => {
      const hit = prev.find((l) => l.key === key);
      if (hit) return prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, l.quantity + quantity) } : l));
      return [...prev, { ...item, options, key, quantity: Math.min(20, Math.max(1, quantity)), note: "" }];
    });
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((prev) => (quantity <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, quantity) } : l))));
  }, []);

  const setNote = useCallback((key: string, note: string) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, note: note.slice(0, 200) } : l)));
  }, []);

  const remove = useCallback((key: string) => setLines((prev) => prev.filter((l) => l.key !== key)), []);
  const removeMany = useCallback((ids: string[]) => setLines((prev) => prev.filter((l) => !ids.includes(l.menuItemId))), []);
  const clear = useCallback(() => setLines([]), []);
  const announceAdded = useCallback((menuItemId: string) => setLastAdded((prev) => ({ menuItemId, n: (prev?.n ?? 0) + 1 })), []);

  const value = useMemo<Ctx>(() => {
    const total = lines.reduce((sum, l) => sum + (lineUnit(l) ?? 0) * l.quantity, 0);
    return {
      slug,
      timePrices,
      windows,
      token,
      state,
      lines,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      total,
      unitPrice,
      lineUnit,
      add,
      setQuantity,
      setNote,
      remove,
      removeMany,
      clear,
      suggestions,
      lastAdded,
      announceAdded,
    };
  }, [slug, timePrices, windows, token, state, lines, unitPrice, lineUnit, add, setQuantity, setNote, remove, removeMany, clear, suggestions, lastAdded, announceAdded]);

  return <OrderingCtx.Provider value={value}>{children}</OrderingCtx.Provider>;
}
