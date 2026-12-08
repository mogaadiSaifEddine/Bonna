/**
 * Escalation of unaccepted orders (pure logic, unit tested).
 * A cron job looks for orders still `pending` after the restaurant's alert delay and emails + pushes the
 * owner once per order. Dedupe goes through `notification_log` rows keyed by `escalationTemplate(orderId)`.
 */

export const DEFAULT_ALERT_AFTER_MINUTES = 2;
export const MAX_ALERT_AFTER_MINUTES = 60;
/** Orders older than this are not escalated (e.g. the first run after a long outage, or forgotten test orders). */
export const ESCALATION_LOOKBACK_MINUTES = 180;
/** A failed email is retried on the next runs, at most this many attempts in total. */
export const ESCALATION_MAX_ATTEMPTS = 3;

export const escalationTemplate = (orderId: string) => `menu-order-pending:${orderId}`;

/** Stored setting → minutes (0 = alerts off). Missing or invalid values fall back to the default. */
export function alertDelayMinutes(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_ALERT_AFTER_MINUTES;
  return Math.min(MAX_ALERT_AFTER_MINUTES, Math.max(0, Math.round(value)));
}

export type EscalationCandidate = {
  id: string;
  status: string;
  createdAt: Date;
  /** The restaurant's `ordering.alertAfterMinutes` (raw stored value). */
  alertAfterMinutes: unknown;
};

export type NotificationLogRow = { template: string; status: string };

/**
 * Orders that should be escalated now: still pending, waited at least the restaurant's delay, not older than the
 * lookback window, never successfully alerted and with fewer than `maxAttempts` failed attempts.
 */
export function selectEscalations<T extends EscalationCandidate>(
  orders: T[],
  log: NotificationLogRow[],
  now: Date,
  opts: { lookbackMinutes?: number; maxAttempts?: number } = {},
): T[] {
  const lookbackMs = (opts.lookbackMinutes ?? ESCALATION_LOOKBACK_MINUTES) * 60_000;
  const maxAttempts = opts.maxAttempts ?? ESCALATION_MAX_ATTEMPTS;
  const sent = new Set<string>();
  const failures = new Map<string, number>();
  for (const row of log) {
    if (row.status === "sent") sent.add(row.template);
    else failures.set(row.template, (failures.get(row.template) ?? 0) + 1);
  }
  return orders.filter((o) => {
    if (o.status !== "pending") return false;
    const delay = alertDelayMinutes(o.alertAfterMinutes);
    if (delay === 0) return false;
    const age = now.getTime() - o.createdAt.getTime();
    if (age < delay * 60_000 || age > lookbackMs) return false;
    const key = escalationTemplate(o.id);
    return !sent.has(key) && (failures.get(key) ?? 0) < maxAttempts;
  });
}

/** Smallest createdAt worth loading for a run (orders between this and `now` may be due). */
export const escalationWindowStart = (now: Date, lookbackMinutes = ESCALATION_LOOKBACK_MINUTES) =>
  new Date(now.getTime() - lookbackMinutes * 60_000);
