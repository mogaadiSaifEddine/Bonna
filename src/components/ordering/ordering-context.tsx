"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isValidTableToken, resolveItemPrice, tunisMinutes, type ItemPrices, type TimeWindow } from "@/lib/order-rules";

export type CartLine = { menuItemId: string; name: string; prices: ItemPrices; quantity: number; note: string };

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
  add: (item: { menuItemId: string; name: string; prices: ItemPrices }) => void;
  setQuantity: (menuItemId: string, quantity: number) => void;
  setNote: (menuItemId: string, note: string) => void;
  remove: (menuItemId: string) => void;
  removeMany: (ids: string[]) => void;
  clear: () => void;
};

const OrderingCtx = createContext<Ctx | null>(null);

export const useOrdering = () => {
  const c = useContext(OrderingCtx);
  if (!c) throw new Error("useOrdering must be used inside OrderingProvider");
  return c;
};

const cartKey = (slug: string) => `bonna-cart:${slug}`;
const tableKey = (slug: string) => `bonna-table:${slug}`;

/**
 * Cart and table state for the public menu. The menu page is statically cached, so
 * everything personal (cart, table token, live ordering state) is read on the client.
 */
export function OrderingProvider({
  slug,
  timePrices,
  windows,
  children,
}: {
  slug: string;
  timePrices: boolean;
  windows: { lunch: TimeWindow; dinner: TimeWindow };
  children: ReactNode;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<OrderingState | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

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
      if (raw) setLines(JSON.parse(raw) as CartLine[]);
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

  const add = useCallback((item: { menuItemId: string; name: string; prices: ItemPrices }) => {
    setLines((prev) => {
      const hit = prev.find((l) => l.menuItemId === item.menuItemId);
      if (hit) return prev.map((l) => (l.menuItemId === item.menuItemId ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l));
      return [...prev, { ...item, quantity: 1, note: "" }];
    });
  }, []);

  const setQuantity = useCallback((menuItemId: string, quantity: number) => {
    setLines((prev) => (quantity <= 0 ? prev.filter((l) => l.menuItemId !== menuItemId) : prev.map((l) => (l.menuItemId === menuItemId ? { ...l, quantity: Math.min(20, quantity) } : l))));
  }, []);

  const setNote = useCallback((menuItemId: string, note: string) => {
    setLines((prev) => prev.map((l) => (l.menuItemId === menuItemId ? { ...l, note: note.slice(0, 200) } : l)));
  }, []);

  const remove = useCallback((menuItemId: string) => setLines((prev) => prev.filter((l) => l.menuItemId !== menuItemId)), []);
  const removeMany = useCallback((ids: string[]) => setLines((prev) => prev.filter((l) => !ids.includes(l.menuItemId))), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<Ctx>(() => {
    const priced = lines.map((l) => ({ ...l, unit: resolveItemPrice(l.prices, windows, { timePrices, nowMin: tunisMinutes() }) }));
    const total = priced.reduce((sum, l) => sum + (l.unit ?? 0) * l.quantity, 0);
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
      add,
      setQuantity,
      setNote,
      remove,
      removeMany,
      clear,
    };
  }, [slug, timePrices, windows, token, state, lines, unitPrice, add, setQuantity, setNote, remove, removeMany, clear]);

  return <OrderingCtx.Provider value={value}>{children}</OrderingCtx.Provider>;
}
