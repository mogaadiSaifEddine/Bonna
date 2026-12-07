import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { restaurants } from "@/db/schema";
import { wifiPayload } from "@/lib/links";
import { MENU_DICT, readableOn } from "@/lib/menu-i18n";
import { qrSvg } from "@/lib/qr";
import { getLinkByCode } from "@/server/links";
import { wifiLang } from "./lang";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const EXTRA = {
  fr: { scan: "Scannez ce code avec l'appareil photo d'un autre téléphone pour vous connecter.", menu: "Voir le menu" },
  ar: { scan: "امسح هذا الرمز بكاميرا هاتف آخر للاتصال.", menu: "عرض القائمة" },
  en: { scan: "Scan this code with another phone's camera to join.", menu: "View the menu" },
};

/** Wi-Fi details page behind a "wifi" short link. */
export default async function WifiPage({ params }: PageProps<"/wifi/[code]">) {
  const { code } = await params;
  const link = await getLinkByCode(code);
  if (!link || !link.active || link.kind !== "wifi" || !link.restaurantId) notFound();
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, link.restaurantId)).limit(1);
  if (!r?.wifiSsid) notFound();

  const lang = await wifiLang();
  const t = MENU_DICT[lang];
  const svg = qrSvg(wifiPayload(r.wifiSsid, r.wifiPassword, r.wifiSecurity), { fg: "#000000", bg: "#ffffff" });

  return (
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 p-6 text-center">
          <p className="text-sm text-stone-600">{r.name}</p>
          <h1 className="text-2xl font-bold">{t.wifi}</h1>
          <dl className="space-y-3 rounded-xl border bg-white p-4 text-start">
            <div>
              <dt className="text-xs text-stone-600">{t.network}</dt>
              <dd dir="ltr" className="font-mono text-lg select-all">{r.wifiSsid}</dd>
            </div>
            {r.wifiPassword && r.wifiSecurity !== "nopass" ? (
              <div>
                <dt className="text-xs text-stone-600">{t.password}</dt>
                <dd dir="ltr" className="font-mono text-lg break-all select-all">{r.wifiPassword}</dd>
              </div>
            ) : null}
          </dl>
          <div className="mx-auto w-48 rounded-lg bg-white p-2" role="img" aria-label={t.wifi} dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="text-xs text-stone-600">{EXTRA[lang].scan}</p>
          <a href={`/m/${r.slug}`} className="rounded-lg px-4 py-2 font-medium" style={{ backgroundColor: r.primaryColor, color: readableOn(r.primaryColor) }}>
            {EXTRA[lang].menu}
          </a>
        </main>
  );
}
