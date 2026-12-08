import { setRequestLocale } from "next-intl/server";
import { AvailabilityPanel, loadTeamPage } from "@/components/team/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function TeamAvailabilityPage({ params }: PageProps<"/[locale]/compte/service/[id]/disponibilite">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/service/${id}/disponibilite`);
  return <AvailabilityPanel data={await loadTeamPage(user, id, "availability")} />;
}
