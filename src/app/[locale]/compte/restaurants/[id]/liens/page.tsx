import { setRequestLocale } from "next-intl/server";
import { LinksTable } from "@/components/links/links-table";
import { ScanStatsView } from "@/components/links/scan-stats";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";
import { listLinks, scanStats } from "@/server/links";

export const metadata = { robots: { index: false } };

export default async function AccountRestaurantLinksPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/liens">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/liens`);
  await loadRestaurantPage(user, id); // ownership check
  const rows = (await listLinks({ restaurantId: id })).filter((r) => r.link.active);
  const stats = await scanStats(rows.map((r) => r.link.id));
  return (
    <div className="space-y-6">
      <LinksTable rows={rows} mode="owner" showRestaurant={false} />
      <ScanStatsView stats={stats} />
    </div>
  );
}
