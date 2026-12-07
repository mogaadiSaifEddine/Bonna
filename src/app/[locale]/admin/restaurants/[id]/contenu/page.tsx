import { setRequestLocale } from "next-intl/server";
import { RestaurantContentView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminRestaurantContentPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/contenu">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  return <RestaurantContentView data={await loadRestaurantPage(user, id)} />;
}
