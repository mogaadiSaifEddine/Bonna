import { setRequestLocale } from "next-intl/server";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { TeamPanel } from "@/components/team/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminTeamPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/equipe">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  return <TeamPanel data={await loadRestaurantPage(user, id)} />;
}
