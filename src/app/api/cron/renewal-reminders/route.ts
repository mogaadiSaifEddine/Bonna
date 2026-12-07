import { sendRenewalReminders } from "@/server/renewal-reminders";

export const dynamic = "force-dynamic";

/** Daily job (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not found", { status: 404 });
  return Response.json(await sendRenewalReminders());
}
