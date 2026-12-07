import { setRequestLocale } from "next-intl/server";
import { RestaurantMenuView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminRestaurantMenuPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/menu">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  return <RestaurantMenuView data={await loadRestaurantPage(user, id)} />;
}
