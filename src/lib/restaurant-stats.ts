/**
 * Pure helpers for the owner statistics dashboard (period math, comparisons,
 * Africa/Tunis bucketing). No DB access here: see `src/server/restaurant-stats.ts`.
 */
import type { MenuOrderStatus } from "./order-rules";

export const STATS_TZ = "Africa/Tunis";
export const STATS_PERIODS = [7, 30, 90] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];
export const DEFAULT_STATS_PERIOD: StatsPeriod = 30;

/**
 * Orders that count as revenue: accepted by staff (or auto-accepted) and not
 * rejected/cancelled. `pending` is excluded (not confirmed yet).
 */
export const REVENUE_STATUSES = ["accepted", "preparing", "ready", "served"] as const satisfies readonly MenuOrderStatus[];
/** Orders that were lost: refused by staff or cancelled after acceptance. */
export const LOST_STATUSES = ["rejected", "cancelled"] as const satisfies readonly MenuOrderStatus[];
/**
 * Auto-accepted orders (requireAcceptance off) get acceptedAt ≈ createdAt.
 * Acceptance faster than this is not a staff decision and is left out of the
 * pending→accepted median.
 */
export const MIN_HUMAN_ACCEPT_SECONDS = 2;

export function parseStatsPeriod(raw: unknown): StatsPeriod {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(v);
  return (STATS_PERIODS as readonly number[]).includes(n) ? (n as StatsPeriod) : DEFAULT_STATS_PERIOD;
}

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" of an instant in a timezone. */
export function dayInZone(at: Date, tz = STATS_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Offset (ms) of a timezone at an instant: local wall time − UTC. */
export function zoneOffsetMs(at: Date, tz = STATS_TZ): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return local - Math.floor(at.getTime() / 1000) * 1000;
}

/** UTC instant of local midnight starting `day` ("YYYY-MM-DD") in a timezone. */
export function zoneMidnight(day: string, tz = STATS_TZ): Date {
  const guess = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  let t = guess - zoneOffsetMs(new Date(guess), tz);
  // Second pass handles a DST change between the guess and the real instant.
  t = guess - zoneOffsetMs(new Date(t), tz);
  return new Date(t);
}

/** Calendar arithmetic on "YYYY-MM-DD" strings. */
export function addDaysStr(day: string, n: number): string {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) + n * DAY_MS;
  return new Date(t).toISOString().slice(0, 10);
}

export type StatsRange = {
  days: StatsPeriod;
  /** First and last local day (inclusive) of the current period. */
  firstDay: string;
  lastDay: string;
  /** Current period [from, to) as UTC instants; `to` is local midnight after today. */
  from: Date;
  to: Date;
  /** Previous period of the same length, [prevFrom, from). */
  prevFrom: Date;
  prevFirstDay: string;
};

/** The last `days` local days including today, and the same-length period just before. */
export function statsRange(days: StatsPeriod, now = new Date(), tz = STATS_TZ): StatsRange {
  const lastDay = dayInZone(now, tz);
  const firstDay = addDaysStr(lastDay, -(days - 1));
  const prevFirstDay = addDaysStr(firstDay, -days);
  return {
    days,
    firstDay,
    lastDay,
    from: zoneMidnight(firstDay, tz),
    to: zoneMidnight(addDaysStr(lastDay, 1), tz),
    prevFrom: zoneMidnight(prevFirstDay, tz),
    prevFirstDay,
  };
}

/** Every local day of the period, in order. */
export function periodDays(range: Pick<StatsRange, "firstDay" | "days">): string[] {
  return Array.from({ length: range.days }, (_, i) => addDaysStr(range.firstDay, i));
}

/** Continuous daily series with zeros for days without rows. */
export function fillDaily(rows: { day: string; n: number }[], range: Pick<StatsRange, "firstDay" | "days">) {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.day, (map.get(r.day) ?? 0) + r.n);
  return periodDays(range).map((day) => ({ day, n: map.get(day) ?? 0 }));
}

export type Comparison = {
  current: number;
  previous: number;
  delta: number;
  /** Relative change in percent, null when the previous value is 0 (no base). */
  pct: number | null;
  trend: "up" | "down" | "flat";
};

export function compare(current: number, previous: number): Comparison {
  const delta = current - previous;
  const pct = previous === 0 ? null : Math.round((delta / previous) * 1000) / 10;
  return { current, previous, delta, pct, trend: delta > 0 ? "up" : delta < 0 ? "down" : "flat" };
}

/** Integer millimes average, 0 when there is nothing to divide. */
export function averageMillimes(total: number, count: number): number {
  return count > 0 ? Math.round(total / count) : 0;
}

/** Share in percent with one decimal, null when the base is 0. */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;
}

/* Heatmap ------------------------------------------------------------------ */

/** Rows come from SQL `extract(isodow …)` (1 = Monday … 7 = Sunday) and `extract(hour …)` in Africa/Tunis. */
export type HeatRow = { dow: number; hour: number; n: number };

/** 7 × 24 grid, Monday first. Out-of-range rows are ignored. */
export function buildHeatmap(rows: HeatRow[]): { grid: number[][]; max: number; total: number } {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  let max = 0, total = 0;
  for (const r of rows) {
    if (!(r.dow >= 1 && r.dow <= 7 && r.hour >= 0 && r.hour <= 23)) continue;
    const v = (grid[r.dow - 1][r.hour] += r.n);
    max = Math.max(max, v);
    total += r.n;
  }
  return { grid, max, total };
}

/** Smallest contiguous hour window that holds every non-zero cell (whole day when empty). */
export function activeHours(grid: number[][]): { start: number; end: number } {
  let start = 24, end = -1;
  for (const row of grid) row.forEach((v, h) => { if (v > 0) { start = Math.min(start, h); end = Math.max(end, h); } });
  return end < 0 ? { start: 0, end: 23 } : { start, end };
}

/** 0 (empty) … 4 (busiest) intensity bucket for a cell. */
export function heatLevel(n: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (n <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((n / max) * 4))) as 1 | 2 | 3 | 4;
}

/** Busiest weekday (1–7) and hour (0–23), or null when empty. */
export function peak(grid: number[][]): { dow: number; hour: number; n: number } | null {
  let best: { dow: number; hour: number; n: number } | null = null;
  grid.forEach((row, d) => row.forEach((n, hour) => { if (n > 0 && (!best || n > best.n)) best = { dow: d + 1, hour, n }; }));
  return best;
}

/* Durations ---------------------------------------------------------------- */

/** Splits seconds into minutes and seconds (rounded to whole seconds). */
export function splitDuration(seconds: number): { min: number; sec: number } {
  const s = Math.max(0, Math.round(seconds));
  return { min: Math.floor(s / 60), sec: s % 60 };
}
