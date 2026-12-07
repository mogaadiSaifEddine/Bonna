/* -------------------------------------------------------------------------- */
/* Order statuses (Orders v1)                                                  */
/* -------------------------------------------------------------------------- */

export const MENU_ORDER_STATUSES = [
  "pending",
  "accepted",
  "rejected",
  "preparing",
  "ready",
  "served",
  "cancelled",
] as const;
export type MenuOrderStatus = (typeof MENU_ORDER_STATUSES)[number];

/** Allowed transitions. Final states have no entry. */
const TRANSITIONS: Record<MenuOrderStatus, readonly MenuOrderStatus[]> = {
  pending: ["accepted", "rejected"],
  accepted: ["preparing", "ready", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served"],
  rejected: [],
  served: [],
  cancelled: [],
};

/** Transitions that must carry a reason. */
const NEEDS_REASON: readonly MenuOrderStatus[] = ["rejected", "cancelled"];

/** Timestamp column stamped when an order enters each status. */
export const STATUS_TIMESTAMP: Partial<Record<MenuOrderStatus, "acceptedAt" | "readyAt" | "servedAt" | "cancelledAt">> = {
  accepted: "acceptedAt",
  ready: "readyAt",
  served: "servedAt",
  cancelled: "cancelledAt",
};

export function canTransition(from: MenuOrderStatus, to: MenuOrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export type TransitionResult =
  | { ok: true }
  | { ok: false; error: "invalid_transition" | "reason_required" };

/** Validates a status change. Pure: the caller performs the write and stamps the timestamp. */
export function checkTransition(
  from: MenuOrderStatus,
  to: MenuOrderStatus,
  reason?: string | null,
): TransitionResult {
  if (!canTransition(from, to)) return { ok: false, error: "invalid_transition" };
  if (NEEDS_REASON.includes(to) && !reason?.trim()) return { ok: false, error: "reason_required" };
  return { ok: true };
}

export function isFinalStatus(status: MenuOrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}


/* -------------------------------------------------------------------------- */
/* Table tokens (format check only) */

export function isValidTableToken(token: string): boolean {
  return token.length >= 10 && token.length <= 64 && /^[a-z0-9]+$/.test(token);
}

/* Caps                                                                        */
/* -------------------------------------------------------------------------- */

export const ORDER_LIMITS = {
  maxLinesPerOrder: 50,
  maxQuantityPerLine: 20,
  maxOrderMillimes: 100_000_000, // 100 000 DT
  /** A table tab older than this is closed automatically on the next order. */
  staleTabHours: 12,
} as const;

/* -------------------------------------------------------------------------- */
/* Tab staleness                                                               */
/* -------------------------------------------------------------------------- */

export function isStaleTab(openedAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - openedAt.getTime() > ORDER_LIMITS.staleTabHours * 3600_000;
}

/* -------------------------------------------------------------------------- */
/* Prices (server-side recompute; client prices are never trusted)            */
/* -------------------------------------------------------------------------- */

export type TimeWindow = { start: string | null | undefined; end: string | null | undefined };
export type ItemPrices = { regular: number | null; lunch: number | null; dinner: number | null };

const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "HH:MM" -> minutes since midnight, or null. */
export function toMinutes(hm: string | null | undefined): number | null {
  if (!hm || !HM.test(hm)) return null;
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

/** True when `nowMin` falls in [start, end); windows may wrap midnight (e.g. 19:00–02:00). */
export function inWindow(nowMin: number, w: TimeWindow): boolean {
  const s = toMinutes(w.start);
  const e = toMinutes(w.end);
  if (s == null || e == null || s === e) return false;
  return s < e ? nowMin >= s && nowMin < e : nowMin >= s || nowMin < e;
}

/** Minutes since midnight in Africa/Tunis for `now`. */
export function tunisMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Tunis" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/**
 * Price for one unit. Without time prices (plan) only the regular price counts.
 * Inside the lunch or dinner window the matching price applies; outside it, the
 * lunch price, then dinner, then regular. Returns null when the item has no price.
 */
export function resolveItemPrice(
  prices: ItemPrices,
  windows: { lunch: TimeWindow; dinner: TimeWindow },
  opts: { timePrices: boolean; nowMin: number },
): number | null {
  if (!opts.timePrices) return prices.regular;
  if (prices.lunch != null && inWindow(opts.nowMin, windows.lunch)) return prices.lunch;
  if (prices.dinner != null && inWindow(opts.nowMin, windows.dinner)) return prices.dinner;
  return prices.lunch ?? prices.dinner ?? prices.regular;
}

export type CartLine = { menuItemId: string; quantity: number; note?: string | null };

/** Quantities and line count within caps. Returns an error code or null. */
export function checkCartShape(lines: CartLine[]): "empty_cart" | "too_many_lines" | "quantity_out_of_range" | null {
  if (lines.length === 0) return "empty_cart";
  if (lines.length > ORDER_LIMITS.maxLinesPerOrder) return "too_many_lines";
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > ORDER_LIMITS.maxQuantityPerLine) return "quantity_out_of_range";
  }
  return null;
}

/** Sum in millimes with the total cap enforced. */
export function sumTotal(lines: { priceMillimes: number; quantity: number }[]): { ok: true; total: number } | { ok: false } {
  let total = 0;
  for (const l of lines) total += l.priceMillimes * l.quantity;
  if (!Number.isSafeInteger(total) || total > ORDER_LIMITS.maxOrderMillimes) return { ok: false };
  return { ok: true, total };
}
