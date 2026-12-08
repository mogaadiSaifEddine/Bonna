/**
 * Subscription date logic (pure). Dates are "YYYY-MM-DD" strings in the
 * Africa/Tunis calendar; `endsOn` is inclusive (last day the menu is online).
 */
import { PERIOD_MONTHS, type BillingCycle } from "@/lib/menu-plans";

export const EXPIRING_DAYS = 14;
/** Days after `endsOn` during which the menu stays online (with an admin warning). */
export const GRACE_DAYS = 3;

export type SubscriptionState = "active" | "expiring" | "grace" | "expired" | "cancelled";

const DAY = 86_400_000;
const toUtc = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new RangeError(`bad date: ${d}`);
  return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function todayInTunis(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * DAY);

/** Adds calendar months, clamping to the month end (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: string, months: number): string {
  const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + months, day = +d.slice(8, 10);
  const target = new Date(Date.UTC(y, m, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return fromUtc(target.getTime());
}

/** Whole days from today to `endsOn` (0 = last day today, negative = past). */
export const daysLeft = (endsOn: string, today: string) => Math.round((toUtc(endsOn) - toUtc(today)) / DAY);

/** A free trial is "expiring" in its last days only (it is always shorter than EXPIRING_DAYS). */
export const TRIAL_EXPIRING_DAYS = 3;

export function subscriptionState(
  sub: { endsOn: string; status: "active" | "cancelled"; trial?: boolean },
  today: string,
): SubscriptionState {
  if (sub.status === "cancelled") return "cancelled";
  const left = daysLeft(sub.endsOn, today);
  if (sub.trial) {
    // Trials have no grace period: the menu goes offline the day after the trial ends.
    if (left > TRIAL_EXPIRING_DAYS) return "active";
    return left >= 0 ? "expiring" : "expired";
  }
  if (left > EXPIRING_DAYS) return "active";
  if (left >= 0) return "expiring";
  if (left >= -GRACE_DAYS) return "grace";
  return "expired";
}

/** Is the public menu online? */
export const isOnline = (state: SubscriptionState) => state === "active" || state === "expiring" || state === "grace";

/** Period length for `periods` × cycle, starting on `startsOn` (end inclusive). */
export function periodEnd(startsOn: string, months: number): string {
  return addDays(addMonths(startsOn, months), -1);
}

/**
 * Renewal: continues right after the current end when still running (no lost
 * days), otherwise restarts today.
 */
export function renewalPeriod(
  current: { endsOn: string } | null,
  months: number,
  today: string,
): { startsOn: string; endsOn: string } {
  const startsOn = current && daysLeft(current.endsOn, today) >= 0 ? addDays(current.endsOn, 1) : today;
  return { startsOn, endsOn: periodEnd(startsOn, months) };
}

export const cycleMonths = (cycle: BillingCycle, periods = 1) => PERIOD_MONTHS[cycle] * periods;
