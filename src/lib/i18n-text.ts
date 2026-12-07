import type { LocalizedText } from "@/db/schema";

/** Picks a localized string with fallback: requested → fr → en → first. */
export function lt(text: LocalizedText | null | undefined, locale: string): string {
  if (!text) return "";
  return text[locale] || text.fr || text.en || Object.values(text).find(Boolean) || "";
}
