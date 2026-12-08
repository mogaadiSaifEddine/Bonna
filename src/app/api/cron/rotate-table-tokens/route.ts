import { rotateDueRestaurants } from "@/server/table-tokens";

export const dynamic = "force-dynamic";

/** Daily job (see vercel.json): rotates table QR tokens for restaurants whose schedule is due. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not found", { status: 404 });
  return Response.json(await rotateDueRestaurants());
}
