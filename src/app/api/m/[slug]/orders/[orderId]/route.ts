import { getOrderForDiner } from "@/server/menu-orders";

const headers = { "Cache-Control": "no-store" };

/** Live status of one order, for the diner's tracking page. */
export async function GET(_request: Request, ctx: RouteContext<"/api/m/[slug]/orders/[orderId]">) {
  const { slug, orderId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return Response.json({ error: "not_found" }, { status: 404, headers });
  const order = await getOrderForDiner(orderId);
  if (!order || order.slug !== slug) return Response.json({ error: "not_found" }, { status: 404, headers });
  return Response.json(order, { headers });
}
