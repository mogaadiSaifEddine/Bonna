import type { Viewport } from "next";
import { dirFor } from "@/i18n/routing";
import { wifiLang } from "./lang";
import "../../globals.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function WifiLayout({ children }: LayoutProps<"/wifi/[code]">) {
  const lang = await wifiLang();
  return (
    <html lang={lang} dir={dirFor(lang)} className="antialiased">
      <body className="min-h-dvh bg-stone-50 text-stone-900">{children}</body>
    </html>
  );
}
