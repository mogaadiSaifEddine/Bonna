import { setRequestLocale } from "next-intl/server";
import { RestaurantMenuView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountRestaurantMenuPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/menu">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/menu`);
  return <RestaurantMenuView data={await loadRestaurantPage(user, id)} />;
}
