import { setRequestLocale } from "next-intl/server";
import { RestaurantMenuView, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };
/** Server actions on this page include the AI menu translation, which can take up to a minute or two. */
export const maxDuration = 120;

export default async function AccountRestaurantMenuPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/menu">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/menu`);
  return <RestaurantMenuView data={await loadRestaurantPage(user, id)} />;
}
