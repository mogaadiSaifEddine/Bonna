import { describe, expect, it } from "vitest";
import { escapeHtml, formatTicketDate, lineTotal, mergeLinesForCashier, renderTicketHtml, ticketTotals, type TicketDoc, type TicketLabels } from "./tickets";

const L: TicketLabels = {
  kitchenTitle: "Ticket cuisine",
  cashierTitle: "Bon de commande",
  nonFiscal: "Bon de commande — non fiscal",
  nonFiscalHint: "À saisir en caisse",
  table: "Table",
  takeaway: "À emporter",
  customer: "Client",
  phone: "Tél.",
  pickup: "Retrait",
  orderedAt: "Commandé le",
  printedAt: "Imprimé le",
  note: "Note",
  comments: "Commentaires",
  total: "Total",
  items: "Articles",
  payment: "Paiement",
  print: "Imprimer",
  close: "Fermer",
  paper: "Papier",
  paperA4: "A4",
};

const doc = (over: Partial<TicketDoc> = {}): TicketDoc => ({
  kind: "kitchen",
  restaurantName: "Café <El> Medina",
  orderSeqs: [42],
  tableLabel: "7",
  takeaway: false,
  createdAt: new Date("2026-12-08T13:05:00Z"),
  printedAt: new Date("2026-12-08T13:06:00Z"),
  lines: [
    { name: "Café direct", quantity: 2, unitMillimes: 2500, note: "sans sucre" },
    { name: "Ojja merguez", quantity: 1, unitMillimes: 14000, details: ["Harissa : forte"] },
  ],
  note: "Vite svp",
  showPrices: false,
  ...over,
});

const opts = { paper: "80" as const, locale: "fr", dir: "ltr" as const, autoPrint: false };

describe("ticket totals", () => {
  it("computes line and grand totals in millimes", () => {
    expect(lineTotal({ quantity: 3, unitMillimes: 2500 })).toBe(7500);
    const t = ticketTotals(doc().lines);
    expect(t.lines.map((l) => l.totalMillimes)).toEqual([5000, 14000]);
    expect(t.totalMillimes).toBe(19000);
    expect(t.units).toBe(3);
  });

  it("rejects unsafe totals", () => {
    expect(() => lineTotal({ quantity: 2, unitMillimes: Number.MAX_SAFE_INTEGER })).toThrow();
  });

  it("merges identical lines for the cashier and drops notes", () => {
    const merged = mergeLinesForCashier([
      { name: "Café", quantity: 1, unitMillimes: 2500, note: "serré" },
      { name: "Thé", quantity: 2, unitMillimes: 2000 },
      { name: "café ", quantity: 2, unitMillimes: 2500 },
      { name: "Café", quantity: 1, unitMillimes: 3000 },
      { name: "Thé", quantity: 1, unitMillimes: 2000, details: ["Menthe"] },
    ]);
    expect(merged).toEqual([
      { name: "Café", quantity: 3, unitMillimes: 2500, details: undefined },
      { name: "Thé", quantity: 2, unitMillimes: 2000, details: undefined },
      { name: "Café", quantity: 1, unitMillimes: 3000, details: undefined },
      { name: "Thé", quantity: 1, unitMillimes: 2000, details: ["Menthe"] },
    ]);
    expect(ticketTotals(merged).totalMillimes).toBe(3 * 2500 + 2 * 2000 + 3000 + 2000);
  });
});

describe("ticket html", () => {
  it("escapes user text", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
    const html = renderTicketHtml(doc({ note: "<script>alert(1)</script>" }), L, opts);
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("Café &lt;El&gt; Medina");
  });

  it("kitchen ticket: no prices by default, notes and details shown, not marked fiscal", () => {
    const html = renderTicketHtml(doc(), L, opts);
    expect(html).toContain("#42");
    expect(html).toContain("Table 7");
    expect(html).toContain("sans sucre");
    expect(html).toContain("+ Harissa : forte");
    expect(html).not.toContain("14,000");
    expect(html).not.toContain("non fiscal");
    expect(html).toContain("Commandé le: 08/12/2026 14:05");
  });

  it("kitchen ticket can include prices", () => {
    const html = renderTicketHtml(doc({ showPrices: true }), L, opts);
    expect(html).toContain("19,000 DT");
  });

  it("cashier ticket: prices, total and the non-fiscal label", () => {
    const html = renderTicketHtml(doc({ kind: "cashier", showPrices: true, takeaway: true, tableLabel: null, customerName: "Sami", customerPhone: "+216 20 000 000" }), L, opts);
    expect(html).toContain("Bon de commande — non fiscal");
    expect(html).toContain("À emporter");
    expect(html).toContain("Sami");
    expect(html).toContain("2 × <bdi dir=\"ltr\">2,500</bdi>");
    expect(html).toContain("<bdi dir=\"ltr\">5,000</bdi>");
    expect(html).toContain("19,000 DT");
  });

  it("renders RTL and paper sizes", () => {
    const ar = renderTicketHtml(doc(), L, { ...opts, locale: "ar", dir: "rtl" });
    expect(ar).toContain('<html lang="ar" dir="rtl">');
    expect(renderTicketHtml(doc(), L, { ...opts, paper: "58" })).toContain("width: 48mm");
    expect(renderTicketHtml(doc(), L, { ...opts, paper: "a4" })).toContain("size: A4");
  });

  it("auto-print only when asked", () => {
    expect(renderTicketHtml(doc(), L, opts)).not.toContain("afterprint");
    expect(renderTicketHtml(doc(), L, { ...opts, autoPrint: true })).toContain("afterprint");
  });

  it("formats dates in Africa/Tunis with Latin digits", () => {
    expect(formatTicketDate(new Date("2026-07-01T22:30:00Z"))).toBe("01/07/2026 23:30");
    expect(formatTicketDate(new Date("2026-07-01T23:30:00Z"))).toBe("02/07/2026 00:30");
  });
});
