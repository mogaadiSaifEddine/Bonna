import { isValidTableToken } from "@/lib/menu-orders";
import { PLAN_FEATURES } from "@/lib/menu-plans";
import { isOnline } from "@/lib/subscription";
import { orderingStateForSlug, tableByToken } from "@/server/menu-orders";
import { currentSubscription, subState } from "@/server/menus";

const headers = { "Cache-Control": "no-store" };

/** Live ordering state for the public menu (the menu page itself is statically cached). */
export async function GET(request: Request, ctx: RouteContext<"/api/m/[slug]/ordering">) {
  const { slug } = await ctx.params;
  const token = new URL(request.url).searchParams.get("t");
  const state = await orderingStateForSlug(slug);
  if (!state) return Response.json({ error: "not_found" }, { status: 404, headers });

  const subscription = await currentSubscription(state.restaurant.id);
  const planOk = PLAN_FEATURES[subscription?.plan ?? "basic"].ordering && isOnline(subState(subscription));
  const s = state.settings;
  const table = token && isValidTableToken(token) ? await tableByToken(state.restaurant.id, token) : null;
  return Response.json(
    {
      open: planOk && state.published && s.enabled && !s.paused,
      paused: s.paused,
      enabled: s.enabled,
      dineIn: s.dineIn && !!table,
      takeaway: s.takeaway,
      tableLabel: table?.label ?? null,
      requireAcceptance: s.requireAcceptance,
      selfService: s.selfService,
      prepMinutes: s.prepMinutes,
    },
    { headers },
  );
}
