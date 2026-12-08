import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/team";
import { getBoard } from "@/server/menu-orders";
import { restaurantOpsRole } from "@/server/team";

const headers = { "Cache-Control": "no-store" };

/** Staff board data (orders, open tabs, service requests), polled by the tablet. Owner, platform staff or team member. */
export async function GET(_request: Request, ctx: RouteContext<"/api/restaurants/[id]/board">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "unauthenticated" }, { status: 401, headers });
  const access = await restaurantOpsRole(user, id);
  if (!access || !can(access.role, "board")) return Response.json({ error: "forbidden" }, { status: 403, headers });
  return Response.json(await getBoard(id), { headers });
}
