import { getCurrentUser } from "@/lib/auth/session";
import { ordersCsv, parseExportRange } from "@/lib/orders-csv";
import { todayInTunis } from "@/lib/subscription";
import { exportLabels, ordersForExport, ticketAccess, ticketLocale } from "@/server/tickets";

/** Menu orders of one restaurant as CSV (?from=YYYY-MM-DD&to=YYYY-MM-DD, Tunis dates, inclusive) for bookkeeping. */
export async function GET(request: Request, ctx: RouteContext<"/api/restaurants/[id]/orders-export">) {
  const { id } = await ctx.params;
  const restaurant = await ticketAccess(await getCurrentUser(), id);
  if (!restaurant) return new Response("Not found", { status: 404 });
  const sp = new URL(request.url).searchParams;
  const range = parseExportRange({ from: sp.get("from"), to: sp.get("to") }, todayInTunis());
  const rows = await ordersForExport(restaurant.id, range);
  const csv = ordersCsv(rows, await exportLabels(ticketLocale(sp.get("locale"))));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="commandes-${restaurant.slug}-${range.from}_${range.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
