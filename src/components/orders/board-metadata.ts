import type { Metadata } from "next";
import { boardPath } from "@/lib/push";

/** Orders board metadata: per-restaurant web app manifest so the board can be installed and opens on itself. */
export function boardMetadata(locale: string, area: "compte" | "admin", restaurantId: string): Metadata {
  const path = boardPath(locale, area, restaurantId);
  return {
    robots: { index: false },
    manifest: `/api/restaurants/${restaurantId}/board-manifest?path=${encodeURIComponent(path)}`,
    appleWebApp: { capable: true, title: "Bonna", statusBarStyle: "default" },
    icons: { apple: "/pwa/apple-touch-icon.png" },
  };
}
