import { setRequestLocale } from "next-intl/server";
import { RestaurantContentView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountRestaurantContentPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/contenu">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/contenu`);
  return <RestaurantContentView data={await loadRestaurantPage(user, id)} />;
}
