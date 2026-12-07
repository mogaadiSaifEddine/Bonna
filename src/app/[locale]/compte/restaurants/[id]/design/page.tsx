import { setRequestLocale } from "next-intl/server";
import { RestaurantDesignView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountRestaurantDesignPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/design">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/design`);
  return <RestaurantDesignView data={await loadRestaurantPage(user, id)} />;
}
