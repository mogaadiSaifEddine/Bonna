/**
 * Money helpers. All amounts are integer millimes (1 DT = 1000 millimes).
 * Display format: "12,500 DT" (comma as decimal separator, 3 decimals).
 */

export const MILLIMES_PER_DINAR = 1000;

export function assertMillimes(value: number): number {
  if (!Number.isSafeInteger(value)) throw new Error(`Invalid millimes amount: ${value}`);
  return value;
}

/** 12500 -> "12,500 DT"; 1234500 -> "1 234,500 DT" */
export function formatTND(millimes: number, opts: { withUnit?: boolean } = {}): string {
  assertMillimes(millimes);
  const negative = millimes < 0;
  const abs = Math.abs(millimes);
  const dinars = Math.floor(abs / MILLIMES_PER_DINAR);
  const rest = abs % MILLIMES_PER_DINAR;
  const dinarsStr = String(dinars).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const out = `${negative ? "-" : ""}${dinarsStr},${String(rest).padStart(3, "0")}`;
  return opts.withUnit === false ? out : `${out} DT`;
}

/** Parses "12,5", "12.500", "12 500,250" (dinars) into millimes. */
export function parseTND(input: string): number {
  const cleaned = input.replace(/\s| |DT|TND/gi, "").replace(",", ".");
  if (!/^-?\d+(\.\d{0,3})?$/.test(cleaned)) throw new Error(`Invalid TND amount: ${input}`);
  const [int, dec = ""] = cleaned.replace("-", "").split(".");
  const value = Number(int) * MILLIMES_PER_DINAR + Number(dec.padEnd(3, "0"));
  return cleaned.startsWith("-") ? -value : value;
}

export const dinars = (dt: number) => Math.round(dt * MILLIMES_PER_DINAR);

/** Percentage of an amount, rounded to the nearest 100 millimes (0,100 DT). */
export function percentOf(millimes: number, percent: number, roundTo = 100): number {
  assertMillimes(millimes);
  const raw = (millimes * percent) / 100;
  return Math.round(raw / roundTo) * roundTo;
}

/**
 * UI variant of formatTND wrapped in a Unicode LTR isolate (U+2066 … U+2069)
 * so "12,500 DT" never flips to "DT 12,500" inside Arabic (RTL) text.
 */
export function money(millimes: number): string {
  return `⁦${formatTND(millimes)}⁩`;
}
