import { randomBytes } from "node:crypto";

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
/* Tokens                                                                      */
/* -------------------------------------------------------------------------- */

const TOKEN_ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";

/** Random, unguessable table token for the QR code (never the table number). 16 chars ≈ 80 bits. */
export function generateTableToken(length = 16): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  return out;
}

export function isValidTableToken(token: string): boolean {
  return token.length >= 10 && token.length <= 64 && /^[a-z0-9]+$/.test(token);
}

/* -------------------------------------------------------------------------- */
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
