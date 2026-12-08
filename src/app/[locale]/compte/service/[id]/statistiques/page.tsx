import { setRequestLocale } from "next-intl/server";
import { StatsPanel, loadTeamPage } from "@/components/team/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function TeamStatsPage({ params }: PageProps<"/[locale]/compte/service/[id]/statistiques">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/service/${id}/statistiques`);
  return <StatsPanel data={await loadTeamPage(user, id, "stats")} />;
}
