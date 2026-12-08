import { setRequestLocale } from "next-intl/server";
import { RestaurantProfileView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountRestaurantPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}`);
  return <RestaurantProfileView data={await loadRestaurantPage(user, id)} adminSubscription={false} base={`/compte/restaurants/${id}`} />;
}
