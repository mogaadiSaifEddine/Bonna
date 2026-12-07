import { getCurrentUser } from "@/lib/auth/session";
import { csvAmount, toCsv } from "@/lib/csv";
import { parseRange, paymentsForExport } from "@/server/reports";

/** Confirmed payments as CSV (admin only) — for the accountant. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return new Response("Not found", { status: 404 });
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const range = parseRange(sp);
  const rows = await paymentsForExport(range);
  const fmt = new Intl.DateTimeFormat("fr-TN", { timeZone: "Africa/Tunis", dateStyle: "short", timeStyle: "short" });
  const csv = toCsv([
    ["Date", "Commande", "Client", "Restaurant", "Type", "Mode", "Montant (DT)", "Référence", "Note"],
    ...rows.map((r) => [r.confirmedAt ? fmt.format(r.confirmedAt) : "", r.orderNumber, r.contact, r.restaurant, r.type, r.method, csvAmount(r.amount), r.reference, r.note]),
    [],
    ["Total", "", "", "", "", "", csvAmount(rows.reduce((s, r) => s + r.amount, 0))],
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bonna-paiements-${range.from}_${range.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
