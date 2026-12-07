import { setRequestLocale } from "next-intl/server";
import { CreateLinkButton } from "@/components/links/link-forms";
import { LinksTable } from "@/components/links/links-table";
import { ScanStatsView } from "@/components/links/scan-stats";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { requireRole } from "@/lib/auth/session";
import { listLinks, scanStats } from "@/server/links";
import { listTemplates, templateView } from "@/server/templates";

export default async function AdminRestaurantLinksPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/liens">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  const { restaurant } = await loadRestaurantPage(user, id);
  const linkTemplates = (await listTemplates("link", user)).map((x) => templateView(x, user, locale));
  const rows = await listLinks({ restaurantId: id });
  const stats = await scanStats(rows.map((r) => r.link.id));
  return (
    <div className="space-y-6">
      <div className="flex justify-end"><CreateLinkButton restaurants={[{ id, name: restaurant.name }]} restaurantId={id} templates={linkTemplates} /></div>
      <LinksTable rows={rows} mode="staff" showRestaurant={false} />
      <ScanStatsView stats={stats} />
    </div>
  );
}
