import type { RestaurantOrdering } from "@/db/schema";

export const TOKEN_ROTATIONS = ["off", "daily", "weekly"] as const;
const INTERVAL_HOURS: Record<(typeof TOKEN_ROTATIONS)[number], number | null> = { off: null, daily: 24, weekly: 168 };

/** True when the restaurant's rotation interval has elapsed (one hour of slack for a cron run that is slightly early). */
export function rotationDue(settings: Pick<RestaurantOrdering, "tokenRotation" | "tokenRotatedAt">, now: Date): boolean {
  const hours = INTERVAL_HOURS[settings.tokenRotation];
  if (!hours) return false;
  if (!settings.tokenRotatedAt) return true;
  return now.getTime() - new Date(settings.tokenRotatedAt).getTime() >= (hours - 1) * 3600_000;
}
