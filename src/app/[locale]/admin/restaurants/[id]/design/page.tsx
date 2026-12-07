import { setRequestLocale } from "next-intl/server";
import { RestaurantDesignView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminRestaurantDesignPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/design">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  return <RestaurantDesignView data={await loadRestaurantPage(user, id)} />;
}
