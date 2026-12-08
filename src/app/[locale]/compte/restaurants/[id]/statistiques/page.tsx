import { setRequestLocale } from "next-intl/server";
import { StatsPanel } from "@/components/stats/stats-panel";
import { requireUser } from "@/lib/auth/session";
import { parseStatsPeriod } from "@/lib/restaurant-stats";

export const metadata = { robots: { index: false } };

export default async function AccountStatsPage({ params, searchParams }: PageProps<"/[locale]/compte/restaurants/[id]/statistiques">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/statistiques`);
  const period = parseStatsPeriod((await searchParams).p);
  return <StatsPanel user={user} restaurantId={id} base={`/compte/restaurants/${id}/statistiques`} period={period} />;
}
