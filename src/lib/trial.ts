/**
 * Self-serve sign-up and free trial rules (pure).
 */
import type { MenuPlan } from "@/lib/menu-plans";
import { addDays, daysLeft } from "@/lib/subscription";

/** Restaurants a client may create on their own; more need staff help. */
export const MAX_SELF_SERVE_RESTAURANTS = 1;
/** Length of the free trial, in days (inclusive of the start day). */
export const TRIAL_DAYS = 14;
/** The trial unlocks every feature (ordering included) so owners can test everything. */
export const TRIAL_PLAN: MenuPlan = "premium";
/** Days before the trial end on which the owner is reminded by email. */
export const TRIAL_REMINDER_DAYS = [3, 1] as const;

/** Trial dates starting `today` ("YYYY-MM-DD", end inclusive). */
export function trialPeriod(today: string): { startsOn: string; endsOn: string } {
  return { startsOn: today, endsOn: addDays(today, TRIAL_DAYS - 1) };
}

/** One trial per client: never if a trial was already used or the client ever had a subscription. */
export function trialEligible(client: { trialUsedAt: Date | null } | null, hadSubscription: boolean): boolean {
  return !!client && !client.trialUsedAt && !hadSubscription;
}

export const canCreateRestaurant = (ownedRestaurants: number) => ownedRestaurants < MAX_SELF_SERVE_RESTAURANTS;

/**
 * Keeps only the subscription that matters for each restaurant (the latest-ending one):
 * older rows superseded by a renewal or a pack must not trigger reminders.
 */
export function latestPerRestaurant<T extends { restaurantId: string; endsOn: string }>(rows: T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    const cur = best.get(r.restaurantId);
    if (!cur || r.endsOn > cur.endsOn) best.set(r.restaurantId, r);
  }
  return [...best.values()];
}

export type ReminderKind = "renewal" | "trial";

/** Which reminder (if any) is due today for a subscription. */
export function reminderDue(
  sub: { endsOn: string; trial: boolean },
  today: string,
  renewalDays: readonly number[],
): { kind: ReminderKind; left: number } | null {
  const left = daysLeft(sub.endsOn, today);
  const days: readonly number[] = sub.trial ? TRIAL_REMINDER_DAYS : renewalDays;
  return days.includes(left) ? { kind: sub.trial ? "trial" : "renewal", left } : null;
}
