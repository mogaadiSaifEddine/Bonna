import { setRequestLocale } from "next-intl/server";
import { StatsPanel } from "@/components/stats/stats-panel";
import { requireUser } from "@/lib/auth/session";
import { parseStatsPeriod } from "@/lib/restaurant-stats";

export const metadata = { robots: { index: false } };

/** Managers see the same statistics as the owner (access: restaurantStatsAccess → capability "stats"). */
export default async function TeamStatsPage({ params, searchParams }: PageProps<"/[locale]/compte/service/[id]/statistiques">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/service/${id}/statistiques`);
  const period = parseStatsPeriod((await searchParams).p);
  return <StatsPanel user={user} restaurantId={id} base={`/compte/service/${id}/statistiques`} period={period} />;
}
