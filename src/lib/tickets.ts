/**
 * Printable kitchen / cashier tickets (pure helpers, no DB).
 *
 * The tickets are NOT fiscal receipts: Bonna only takes the order; the cashier
 * rings it into the restaurant's certified cash register. Keep that wording on
 * every cashier ticket and never add fiscal-looking fields (tax ids, VAT…).
 */

import { formatTND } from "@/lib/money";

export const PRINT_PAPERS = ["58", "80", "a4"] as const;
export type PrintPaper = (typeof PRINT_PAPERS)[number];

export const isPrintPaper = (v: unknown): v is PrintPaper => typeof v === "string" && (PRINT_PAPERS as readonly string[]).includes(v);

/**
 * One printed line. `unitMillimes` is the price of one unit as charged
 * (options included). `details` are extra sub-lines printed under the name
 * (e.g. chosen options "Sauce : harissa"); append them when order items carry options.
 */
export type TicketLine = {
  name: string;
  quantity: number;
  unitMillimes: number;
  note?: string | null;
  details?: string[];
};

export type PricedLine = TicketLine & { totalMillimes: number };

export function lineTotal(l: Pick<TicketLine, "quantity" | "unitMillimes">): number {
  const total = l.unitMillimes * l.quantity;
  if (!Number.isSafeInteger(total)) throw new Error("Invalid line total");
  return total;
}

/** Lines with their totals, the grand total and the number of units. */
export function ticketTotals(lines: TicketLine[]): { lines: PricedLine[]; totalMillimes: number; units: number } {
  const priced = lines.map((l) => ({ ...l, totalMillimes: lineTotal(l) }));
  return {
    lines: priced,
    totalMillimes: priced.reduce((s, l) => s + l.totalMillimes, 0),
    units: priced.reduce((s, l) => s + l.quantity, 0),
  };
}

/**
 * Cashier view of a table tab: identical articles (same name, unit price and
 * details) from several orders are merged so they can be rung up once.
 * Notes are kitchen information and are dropped. Order of first appearance is kept.
 */
export function mergeLinesForCashier(lines: TicketLine[]): TicketLine[] {
  const out = new Map<string, TicketLine>();
  for (const l of lines) {
    const key = JSON.stringify([l.name.trim().toLowerCase(), l.unitMillimes, l.details ?? []]);
    const cur = out.get(key);
    if (cur) cur.quantity += l.quantity;
    else out.set(key, { name: l.name, quantity: l.quantity, unitMillimes: l.unitMillimes, details: l.details ? [...l.details] : undefined });
  }
  return [...out.values()];
}

/* -------------------------------------------------------------------------- */
/* HTML rendering                                                              */
/* -------------------------------------------------------------------------- */

export type TicketKind = "kitchen" | "cashier";

export type TicketDoc = {
  kind: TicketKind;
  restaurantName: string;
  /** "#42" for an order, "#42, #45" for a tab. */
  orderSeqs: number[];
  /** Table label, or null for takeaway. */
  tableLabel: string | null;
  takeaway: boolean;
  customerName?: string | null;
  customerPhone?: string | null;
  pickupAt?: Date | null;
  createdAt: Date;
  printedAt: Date;
  lines: TicketLine[];
  note?: string | null;
  /** Customer comments added after ordering (kitchen info). */
  comments?: string[];
  /** Kitchen tickets show prices only when the restaurant asks for it; cashier tickets always do. */
  showPrices: boolean;
  /** Tab already closed: how it was paid (translated label). */
  paymentLabel?: string | null;
};

/** Every visible string, already translated. */
export type TicketLabels = {
  kitchenTitle: string;
  cashierTitle: string;
  nonFiscal: string;
  nonFiscalHint: string;
  /** Prefix before the table label ("Table"). */
  table: string;
  takeaway: string;
  customer: string;
  phone: string;
  pickup: string;
  orderedAt: string;
  printedAt: string;
  note: string;
  comments: string;
  total: string;
  items: string;
  payment: string;
  print: string;
  close: string;
  paper: string;
  paperA4: string;
};

export type RenderOptions = {
  paper: PrintPaper;
  locale: string;
  dir: "ltr" | "rtl";
  autoPrint: boolean;
  /** Links for the on-screen paper switcher (screen only). */
  paperLinks?: Partial<Record<PrintPaper, string>>;
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Date and time in Africa/Tunis as "08/12/2026" and "14:05" (fixed format, Latin digits, no bidi marks). */
export function tunisDateTime(d: Date): { date: string; time: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Tunis",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.day}/${p.month}/${p.year}`, time: `${p.hour === "24" ? "00" : p.hour}:${p.minute}` };
}

export const formatTicketDate = (d: Date) => {
  const { date, time } = tunisDateTime(d);
  return `${date} ${time}`;
};

export const formatTicketTime = (d: Date) => tunisDateTime(d).time;

/** Amount kept left-to-right inside Arabic text. */
const amount = (m: number) => `<bdi dir="ltr">${escapeHtml(formatTND(m))}</bdi>`;
const amountNoUnit = (m: number) => `<bdi dir="ltr">${escapeHtml(formatTND(m, { withUnit: false }))}</bdi>`;

/** Printable width of the content per paper (thermal heads print ~48 mm on 58 mm rolls, ~72 mm on 80 mm). */
const PAPER_CSS: Record<PrintPaper, { page: string; width: string; base: string }> = {
  // Thermal rolls: no page height on purpose. A fixed height would feed (and waste) a whole
  // "page" of paper per ticket; the roll paper size chosen in the printer driver decides and
  // the printer cuts after the content. Only the content width is fixed.
  "58": { page: "margin: 0;", width: "48mm", base: "12.5px" },
  "80": { page: "margin: 0;", width: "72mm", base: "14px" },
  a4: { page: "size: A4 portrait; margin: 15mm;", width: "120mm", base: "15px" },
};

export function renderTicketHtml(doc: TicketDoc, L: TicketLabels, opts: RenderOptions): string {
  const e = escapeHtml;
  const paper = PAPER_CSS[opts.paper];
  const kitchen = doc.kind === "kitchen";
  const { lines, totalMillimes, units } = ticketTotals(doc.lines);
  const title = kitchen ? L.kitchenTitle : L.cashierTitle;
  const seqs = doc.orderSeqs.map((s) => `#${s}`).join(", ");
  const where = doc.takeaway ? L.takeaway : `${L.table} ${doc.tableLabel ?? "?"}`;

  const lineHtml = lines
    .map((l) => {
      const details = (l.details ?? []).map((d) => `<div class="detail">+ ${e(d)}</div>`).join("");
      const note = l.note ? `<div class="note">» ${e(l.note)}</div>` : "";
      const price = doc.showPrices
        ? `<div class="price"><span>${l.quantity} × ${amountNoUnit(l.unitMillimes)}</span><span>${amountNoUnit(l.totalMillimes)}</span></div>`
        : "";
      return `<li class="line"><div class="name"><span class="qty">${l.quantity}×</span><span>${e(l.name)}</span></div>${details}${note}${price}</li>`;
    })
    .join("");

  const meta: string[] = [];
  if (doc.takeaway && doc.customerName) meta.push(`<div>${e(L.customer)}: <b>${e(doc.customerName)}</b></div>`);
  if (doc.takeaway && doc.customerPhone && !kitchen) meta.push(`<div>${e(L.phone)}: <bdi dir="ltr">${e(doc.customerPhone)}</bdi></div>`);
  if (doc.pickupAt) meta.push(`<div class="pickup">${e(L.pickup)}: <b>${e(formatTicketTime(doc.pickupAt))}</b></div>`);
  meta.push(`<div>${e(L.orderedAt)}: ${e(formatTicketDate(doc.createdAt))}</div>`);

  const notes: string[] = [];
  if (doc.note) notes.push(`<div class="block"><b>${e(L.note)}:</b> ${e(doc.note)}</div>`);
  if (kitchen && doc.comments?.length) notes.push(`<div class="block"><b>${e(L.comments)}:</b>${doc.comments.map((c) => `<div>“${e(c)}”</div>`).join("")}</div>`);

  const totalHtml = doc.showPrices
    ? `<div class="total"><span>${e(L.total)}</span><span>${amount(totalMillimes)}</span></div>`
    : "";
  const payment = doc.paymentLabel ? `<div>${e(L.payment)}: ${e(doc.paymentLabel)}</div>` : "";
  const nonFiscal = kitchen ? "" : `<div class="nonfiscal"><b>${e(L.nonFiscal)}</b><div>${e(L.nonFiscalHint)}</div></div>`;

  const paperLinks = opts.paperLinks
    ? PRINT_PAPERS.map((p) => {
        const href = opts.paperLinks?.[p];
        const label = p === "a4" ? L.paperA4 : `${p} mm`;
        return href ? `<a href="${e(href)}"${p === opts.paper ? ' aria-current="true"' : ""}>${e(label)}</a>` : "";
      }).join("")
    : "";

  const fontStack = opts.dir === "rtl"
    ? `"Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif`
    : `ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, "Courier New", monospace`;
  const big = kitchen ? "1.35em" : "1.05em";

  return `<!DOCTYPE html>
<html lang="${e(opts.locale)}" dir="${opts.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(title)} ${e(seqs)} · ${e(doc.restaurantName)}</title>
<style>
@page { ${paper.page} }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { font-family: ${fontStack}; font-size: ${paper.base}; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ticket { width: ${paper.width}; margin: 0 auto; padding: 2mm 0 6mm; }
.center { text-align: center; }
.resto { font-size: 1.15em; font-weight: 700; text-align: center; overflow-wrap: anywhere; }
.kind { text-align: center; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; margin-top: 1mm; }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; margin-top: 2mm; }
.seq { font-size: ${kitchen ? "2.2em" : "1.6em"}; font-weight: 800; }
.where { font-size: ${kitchen ? "1.6em" : "1.2em"}; font-weight: 800; text-align: end; overflow-wrap: anywhere; }
.meta { margin-top: 1mm; }
.pickup { font-size: 1.15em; }
hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
ul { list-style: none; margin: 0; padding: 0; }
.line { padding: 1mm 0; break-inside: avoid; }
.line + .line { border-top: 1px dotted #000; }
.name { display: flex; gap: 2mm; font-size: ${big}; font-weight: 700; overflow-wrap: anywhere; }
.qty { min-width: 2.2em; font-weight: 800; }
.detail, .note { padding-inline-start: 2.6em; }
.note { font-weight: 700; font-style: italic; }
.price { display: flex; justify-content: space-between; padding-inline-start: 2.6em; font-variant-numeric: tabular-nums; }
.total { display: flex; justify-content: space-between; font-size: 1.3em; font-weight: 800; margin-top: 1mm; }
.block { margin-top: 1.5mm; overflow-wrap: anywhere; }
.nonfiscal { margin-top: 3mm; border: 2px solid #000; padding: 1.5mm; text-align: center; }
.small { font-size: .85em; }
.toolbar { position: sticky; top: 0; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center; padding: 10px; background: #f4f4f5; border-bottom: 1px solid #ddd; font-family: system-ui, sans-serif; font-size: 15px; }
.toolbar button, .toolbar a { min-height: 44px; padding: 0 16px; border-radius: 8px; border: 1px solid #bbb; background: #fff; color: #000; font: inherit; text-decoration: none; display: inline-flex; align-items: center; cursor: pointer; }
.toolbar button.primary { background: #111; color: #fff; border-color: #111; font-weight: 700; }
.toolbar a[aria-current] { border-color: #111; font-weight: 700; }
@media screen { body { background: #e5e5e5; } .ticket { background: #fff; padding: 4mm; margin: 12px auto; box-shadow: 0 1px 4px rgba(0,0,0,.2); width: calc(${paper.width} + 8mm); } }
@media print { .toolbar { display: none !important; } }
</style>
</head>
<body>
<div class="toolbar" role="toolbar">
<button type="button" class="primary" id="print-btn">${e(L.print)}</button>
${paperLinks ? `<span>${e(L.paper)}:</span>${paperLinks}` : ""}
<button type="button" id="close-btn">${e(L.close)}</button>
</div>
<main class="ticket">
<div class="resto">${e(doc.restaurantName)}</div>
<div class="kind">${e(title)}</div>
<div class="head"><span class="seq">${e(seqs)}</span><span class="where">${e(where)}</span></div>
<div class="meta">${meta.join("")}</div>
<hr>
<ul>${lineHtml}</ul>
<hr>
<div class="small">${e(L.items)}: ${units}</div>
${totalHtml}
${notes.join("")}
${payment}
${nonFiscal}
<div class="center small" style="margin-top:2mm">${e(L.printedAt)}: ${e(formatTicketDate(doc.printedAt))}</div>
</main>
<script>
document.getElementById("print-btn").addEventListener("click", function () { window.print(); });
document.getElementById("close-btn").addEventListener("click", function () { if (window.opener) window.close(); else history.back(); });
${opts.autoPrint ? `window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 150); });
window.addEventListener("afterprint", function () { if (window.opener) window.close(); });` : ""}
</script>
</body>
</html>`;
}
