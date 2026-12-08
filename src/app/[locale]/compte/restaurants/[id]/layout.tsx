import { RestaurantHeader, loadRestaurantPage } from "@/components/restaurants/pages";
import { BackLink } from "@/components/ui/back-link";
import { requireUser } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";

export default async function AccountRestaurantLayout({ children, params }: LayoutProps<"/[locale]/compte/restaurants/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/compte/restaurants/${id}`);
  const data = await loadRestaurantPage(user, id);
  const t = await getTranslations("common");
  return (
    <div className="space-y-6">
      <BackLink href="/compte" label={t("back")} />
      <RestaurantHeader data={data} base={`/compte/restaurants/${id}`} />
      {children}
    </div>
  );
}
