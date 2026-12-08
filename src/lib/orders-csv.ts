/**
 * Bookkeeping CSV of menu orders (dine-in + takeaway) for one restaurant.
 * Same conventions as /api/reports/payments: ";" separator, BOM, decimal comma.
 */

import { csvAmount, toCsv } from "@/lib/csv";
import { tunisDateTime } from "@/lib/tickets";

export type ExportOrder = {
  seq: number;
  createdAt: Date;
  kind: "dine_in" | "takeaway";
  tableLabel: string | null;
  customerName: string | null;
  status: string;
  totalMillimes: number;
  /** Payment method of the closed tab (dine-in), null when open / takeaway. */
  paymentMethod: string | null;
  items: { name: string; quantity: number }[];
};

export type ExportLabels = {
  headers: [order: string, date: string, time: string, kind: string, table: string, customer: string, items: string, total: string, status: string, payment: string];
  kind: Record<ExportOrder["kind"], string>;
  status: Record<string, string>;
  payment: Record<string, string>;
  /** Label of the final row (sum of orders that were not rejected / cancelled). */
  totalRow: string;
};

/** Orders that never became a sale. */
export const NOT_SOLD = new Set(["rejected", "cancelled", "pending"]);

/** "2 × Café | 1 × Thé" (" | " so the cell stays readable and never collides with ";"). */
export const itemsCell = (items: ExportOrder["items"]) => items.map((i) => `${i.quantity} × ${i.name}`).join(" | ");

export function ordersCsv(rows: ExportOrder[], L: ExportLabels): string {
  const sold = rows.filter((r) => !NOT_SOLD.has(r.status)).reduce((s, r) => s + r.totalMillimes, 0);
  return toCsv([
    [...L.headers],
    ...rows.map((r) => {
      const { date, time } = tunisDateTime(r.createdAt);
      return [
        `#${r.seq}`,
        date,
        time,
        L.kind[r.kind],
        r.tableLabel ?? "",
        r.customerName ?? "",
        itemsCell(r.items),
        csvAmount(r.totalMillimes),
        L.status[r.status] ?? r.status,
        r.paymentMethod ? (L.payment[r.paymentMethod] ?? r.paymentMethod) : "",
      ];
    }),
    [],
    [L.totalRow, "", "", "", "", "", "", csvAmount(sold)],
  ]);
}

export type DateRange = { from: string; to: string };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** Inclusive Tunis dates; defaults to `today`; swapped when reversed; at most `maxDays` long. */
export function parseExportRange(sp: { from?: unknown; to?: unknown }, today: string, maxDays = 366): DateRange {
  let from = isDay(sp.from) ? sp.from : today;
  let to = isDay(sp.to) ? sp.to : isDay(sp.from) ? sp.from : today;
  if (from > to) [from, to] = [to, from];
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (days >= maxDays) from = new Date(Date.parse(`${to}T00:00:00Z`) - (maxDays - 1) * 86_400_000).toISOString().slice(0, 10);
  return { from, to };
}
