import { setRequestLocale } from "next-intl/server";
import { loadRestaurantPage } from "@/components/restaurants/pages";
import { TablesPanel } from "@/components/orders/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function AccountTablesPage({ params }: PageProps<"/[locale]/compte/restaurants/[id]/tables">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/restaurants/${id}/tables`);
  return <TablesPanel data={await loadRestaurantPage(user, id)} user={user} />;
}
