/**
 * CSV for Excel in FR/TN locales: ";" separator, UTF-8 BOM, CRLF, decimal
 * comma amounts. Cells starting with = + - @ are prefixed to prevent formula
 * injection.
 */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

/** Millimes → "12,500" (no currency, for spreadsheets). */
export const csvAmount = (m: number) => (m / 1000).toFixed(3).replace(".", ",");
