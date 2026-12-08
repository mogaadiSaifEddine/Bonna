import { getCurrentUser } from "@/lib/auth/session";
import { renderTicketHtml } from "@/lib/tickets";
import { orderingSettings } from "@/server/menu-orders";
import { htmlResponse, orderTicketData, ticketAccess, ticketLabels, ticketQuery } from "@/server/tickets";

/**
 * Printable ticket for one order (HTML for 58/80 mm thermal printers or A4).
 * ?type=kitchen (default; prices only if the restaurant enabled them) or ?type=cashier (non-fiscal order slip).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/restaurants/[id]/tickets/orders/[orderId]">) {
  const { id, orderId } = await ctx.params;
  const restaurant = await ticketAccess(await getCurrentUser(), id);
  if (!restaurant) return new Response("Not found", { status: 404 });
  const settings = orderingSettings(restaurant);
  const q = ticketQuery(request, settings.printPaper);
  const data = await orderTicketData(restaurant.id, orderId, q.locale);
  if (!data) return new Response("Not found", { status: 404 });
  const kind = new URL(request.url).searchParams.get("type") === "cashier" ? "cashier" : "kitchen";
  const o = data.order;
  const html = renderTicketHtml(
    {
      kind,
      restaurantName: restaurant.name,
      orderSeqs: [o.seq],
      tableLabel: data.tableLabel,
      takeaway: o.kind === "takeaway",
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      pickupAt: o.pickupAt,
      createdAt: o.createdAt,
      printedAt: new Date(),
      lines: data.lines,
      note: o.note,
      comments: data.comments,
      showPrices: kind === "cashier" || settings.kitchenTicketPrices,
    },
    await ticketLabels(q.locale),
    q,
  );
  return htmlResponse(html);
}
