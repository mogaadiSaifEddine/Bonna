import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { productionSheet } from "@/server/production-sheet";

export async function GET(_request: Request, ctx: RouteContext<"/api/orders/[id]/production-sheet">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!isStaff(user) || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const bytes = await productionSheet(id);
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="production-${id.slice(0, 8)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
