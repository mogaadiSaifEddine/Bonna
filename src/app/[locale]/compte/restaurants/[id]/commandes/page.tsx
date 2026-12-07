import { setRequestLocale } from "next-intl/server";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { OrdersPanel } from "@/components/orders/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountOrdersPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/commandes">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/commandes`);
  return <OrdersPanel data={await loadRestaurantPage(user, id)} />;
}
