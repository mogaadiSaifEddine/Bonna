import "server-only";
import { env } from "@/lib/env";
import { getSetting } from "@/server/settings";

/** WhatsApp number shown on public pages: the admin setting, else the env/default. */
export async function contactWhatsapp(): Promise<string> {
  try {
    return await getSetting("whatsapp_number");
  } catch {
    return env().ADMIN_WHATSAPP; // no database at build time
  }
}
