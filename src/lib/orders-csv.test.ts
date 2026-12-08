import { describe, expect, it } from "vitest";
import { itemsCell, ordersCsv, parseExportRange, type ExportLabels } from "./orders-csv";

const L: ExportLabels = {
  headers: ["Commande", "Date", "Heure", "Type", "Table", "Client", "Articles", "Total (DT)", "Statut", "Paiement"],
  kind: { dine_in: "Sur place", takeaway: "À emporter" },
  status: { served: "Servie", cancelled: "Annulée", ready: "Prête", pending: "Nouvelle" },
  payment: { cash: "Espèces", card: "Carte" },
  totalRow: "Total",
};

describe("orders csv", () => {
  it("formats rows with Tunis time, decimal comma and the sold total", () => {
    const csv = ordersCsv(
      [
        { seq: 41, createdAt: new Date("2026-12-07T23:30:00Z"), kind: "dine_in", tableLabel: "7", customerName: null, status: "served", totalMillimes: 12500, paymentMethod: "cash", items: [{ name: "Café", quantity: 2 }, { name: "Ojja; merguez", quantity: 1 }] },
        { seq: 42, createdAt: new Date("2026-12-08T10:05:00Z"), kind: "takeaway", tableLabel: null, customerName: "=Sami", status: "cancelled", totalMillimes: 4000, paymentMethod: null, items: [] },
        { seq: 43, createdAt: new Date("2026-12-08T11:00:00Z"), kind: "takeaway", tableLabel: null, customerName: "Lina", status: "ready", totalMillimes: 250, paymentMethod: null, items: [{ name: "Thé", quantity: 1 }] },
      ],
      L,
    );
    const lines = csv.split("\r\n");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(lines[0]).toBe("﻿Commande;Date;Heure;Type;Table;Client;Articles;Total (DT);Statut;Paiement");
    // 23:30 UTC on 7 Dec is 00:30 on 8 Dec in Tunis (UTC+1).
    expect(lines[1]).toBe('#41;08/12/2026;00:30;Sur place;7;;"2 × Café | 1 × Ojja; merguez";12,500;Servie;Espèces');
    expect(lines[2]).toBe("#42;08/12/2026;11:05;À emporter;;'=Sami;;4,000;Annulée;");
    expect(lines[3]).toBe("#43;08/12/2026;12:00;À emporter;;Lina;1 × Thé;0,250;Prête;");
    expect(lines[5]).toBe("Total;;;;;;;12,750");
  });

  it("builds the items cell", () => {
    expect(itemsCell([{ name: "A", quantity: 3 }])).toBe("3 × A");
    expect(itemsCell([])).toBe("");
  });

  it("parses date ranges", () => {
    expect(parseExportRange({}, "2026-12-08")).toEqual({ from: "2026-12-08", to: "2026-12-08" });
    expect(parseExportRange({ from: "2026-12-01" }, "2026-12-08")).toEqual({ from: "2026-12-01", to: "2026-12-01" });
    expect(parseExportRange({ from: "2026-12-05", to: "2026-12-01" }, "2026-12-08")).toEqual({ from: "2026-12-01", to: "2026-12-05" });
    expect(parseExportRange({ from: "bad", to: "2026-12-03" }, "2026-12-08")).toEqual({ from: "2026-12-03", to: "2026-12-08" });
    expect(parseExportRange({ from: "2020-01-01", to: "2026-12-31" }, "2026-12-08")).toEqual({ from: "2025-12-31", to: "2026-12-31" });
  });
});
