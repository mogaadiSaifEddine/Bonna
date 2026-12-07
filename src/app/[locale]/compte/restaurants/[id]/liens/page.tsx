import { setRequestLocale } from "next-intl/server";
import { LinksTable } from "@/components/links/links-table";
import { ScanStatsView } from "@/components/links/scan-stats";
import { OwnerQr } from "@/components/links/owner-qr";
import { NfcPanel } from "@/components/templates/nfc-panel";
import type { QrTemplateView } from "@/components/links/qr-designer";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";
import type { QrTemplateData } from "@/lib/templates";
import { nfcFit } from "@/lib/links";
import { listLinks, scanStats, shortUrl } from "@/server/links";
import { listTemplates, templateView } from "@/server/templates";

export const metadata = { robots: { index: false } };

export default async function AccountRestaurantLinksPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/liens">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/liens`);
  const { restaurant } = await loadRestaurantPage(user, id); // ownership check
  const rows = (await listLinks({ restaurantId: id })).filter((r) => r.link.active);
  const qrTemplates: QrTemplateView[] = (await listTemplates("qr", user)).map((x) => ({ ...templateView(x, user, locale), data: x.data as QrTemplateData }));
  const qrLinks = rows.map((r) => ({ id: r.link.id, label: r.link.label || r.link.code, hasWifi: r.link.kind === "wifi" && !!restaurant.wifiSsid }));
  const nfcTemplates = (await listTemplates("nfc", user)).map((x) => templateView(x, user, locale));
  const nfcBytes = rows[0] ? nfcFit(shortUrl(rows[0].link.code)).bytes : 0;
  const stats = await scanStats(rows.map((r) => r.link.id));
  return (
    <div className="space-y-6">
      <LinksTable rows={rows} mode="owner" showRestaurant={false} />
      {qrLinks.length > 0 ? <OwnerQr links={qrLinks} hasLogo={!!restaurant.logoUploadId} defaultFg={restaurant.primaryColor} templates={qrTemplates} /> : null}
      {qrLinks.length > 0 ? <NfcPanel templates={nfcTemplates} bytes={nfcBytes} isAdmin={false} /> : null}
      <ScanStatsView stats={stats} />
    </div>
  );
}
