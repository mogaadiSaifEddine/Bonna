import { runOrderEscalations } from "@/server/order-alerts";

export const dynamic = "force-dynamic";

/**
 * Every-minute job (see vercel.json): emails + pushes the owner about orders still pending after
 * the restaurant's alert delay. Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * Vercel Hobby only allows daily crons: on Hobby, call this URL every minute from an external
 * scheduler (cron-job.org, GitHub Actions…) with the same Bearer header instead.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not found", { status: 404 });
  return Response.json(await runOrderEscalations());
}
