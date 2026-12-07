import { headers } from "next/headers";

export async function wifiLang() {
  const accept = ((await headers()).get("accept-language") ?? "").toLowerCase();
  return (["ar", "en", "fr"] as const).find((l) => accept.startsWith(l)) ?? "fr";
}
