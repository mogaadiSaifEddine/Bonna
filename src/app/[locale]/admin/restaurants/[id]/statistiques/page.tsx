import { setRequestLocale } from "next-intl/server";
import { StatsPanel } from "@/components/stats/stats-panel";
import { requireRole } from "@/lib/auth/session";
import { parseStatsPeriod } from "@/lib/restaurant-stats";

export default async function AdminStatsPage({ params, searchParams }: PageProps<"/[locale]/admin/restaurants/[id]/statistiques">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  const period = parseStatsPeriod((await searchParams).p);
  return <StatsPanel user={user} restaurantId={id} base={`/admin/restaurants/${id}/statistiques`} period={period} />;
}
