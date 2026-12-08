import { setRequestLocale } from "next-intl/server";
import { RestaurantProfileView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminRestaurantPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  const data = await loadRestaurantPage(user, id);
  return <RestaurantProfileView data={data} adminSubscription={user.role === "admin"} base={`/admin/restaurants/${id}`} />;
}
