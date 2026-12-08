import { setRequestLocale } from "next-intl/server";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { TeamPanel } from "@/components/team/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountTeamPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/equipe">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/equipe`);
  // Owner only: loadRestaurantPage 404s for anyone else (team members included).
  return <TeamPanel data={await loadRestaurantPage(user, id)} />;
}
