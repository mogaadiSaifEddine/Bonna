import { getCurrentUser } from "@/lib/auth/session";
import { getBoard } from "@/server/menu-orders";
import { restaurantViewAccess } from "@/server/menus";

const headers = { "Cache-Control": "no-store" };

/** Staff board data (orders, open tabs, service requests), polled by the tablet. */
export async function GET(_request: Request, ctx: RouteContext<"/api/restaurants/[id]/board">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "unauthenticated" }, { status: 401, headers });
  const restaurant = await restaurantViewAccess(user, id);
  if (!restaurant) return Response.json({ error: "forbidden" }, { status: 403, headers });
  return Response.json(await getBoard(id), { headers });
}
