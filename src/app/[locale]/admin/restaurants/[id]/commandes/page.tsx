import { setRequestLocale } from "next-intl/server";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { OrdersPanel } from "@/components/orders/pages";
import { boardMetadata } from "@/components/orders/board-metadata";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata({ params }: PageProps<"/[locale]/admin/restaurants/[id]/commandes">) {
  const { locale, id } = await params;
  return boardMetadata(locale, "admin", id);
}

export default async function AdminOrdersPage({ params }: PageProps<"/[locale]/admin/restaurants/[id]/commandes">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  return <OrdersPanel data={await loadRestaurantPage(user, id)} />;
}
