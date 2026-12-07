import type { Viewport } from "next";
import { dirFor, menuLocales } from "@/i18n/routing";
import "../../../globals.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

/** Root layout for public menus: no client providers, no client JS of our own. */
export default async function MenuLayout({ children, params }: LayoutProps<"/m/[slug]/[[...lang]]">) {
  const { lang } = await params;
  const l = lang?.[0] && (menuLocales as readonly string[]).includes(lang[0]) ? lang[0] : "fr";
  return (
    <html lang={l} dir={dirFor(l)} className="scroll-smooth antialiased">
      <body className="min-h-dvh bg-stone-50 text-stone-900">{children}</body>
    </html>
  );
}
