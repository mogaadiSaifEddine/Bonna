import { setRequestLocale } from "next-intl/server";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { TablesPanel } from "@/components/orders/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminTablesPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/tables">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  return <TablesPanel data={await loadRestaurantPage(user, id)} user={user} />;
}
