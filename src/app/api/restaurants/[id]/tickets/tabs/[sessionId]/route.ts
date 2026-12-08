import { getCurrentUser } from "@/lib/auth/session";
import { mergeLinesForCashier, renderTicketHtml } from "@/lib/tickets";
import { orderingSettings } from "@/server/menu-orders";
import { htmlResponse, paymentLabel, tabTicketData, ticketAccess, ticketLabels, ticketQuery } from "@/server/tickets";

/** Cashier summary of a table tab (non-fiscal order slip to ring into the cash register). */
export async function GET(request: Request, ctx: RouteContext<"/api/restaurants/[id]/tickets/tabs/[sessionId]">) {
  const { id, sessionId } = await ctx.params;
  const restaurant = await ticketAccess(await getCurrentUser(), id);
  if (!restaurant) return new Response("Not found", { status: 404 });
  const q = ticketQuery(request, orderingSettings(restaurant).printPaper);
  const data = await tabTicketData(restaurant.id, sessionId, q.locale);
  if (!data) return new Response("Not found", { status: 404 });
  const html = renderTicketHtml(
    {
      kind: "cashier",
      restaurantName: restaurant.name,
      orderSeqs: data.seqs,
      tableLabel: data.tableLabel,
      takeaway: false,
      createdAt: data.session.openedAt,
      printedAt: new Date(),
      lines: mergeLinesForCashier(data.lines),
      showPrices: true,
      paymentLabel: data.session.status === "closed" ? await paymentLabel(q.locale, data.session.paymentMethod) : null,
    },
    await ticketLabels(q.locale),
    q,
  );
  return htmlResponse(html);
}
