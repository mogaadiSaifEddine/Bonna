import { RestaurantHeader, loadRestaurantPage } from "@/components/restaurants/pages";
import { requireRole } from "@/lib/auth/session";

export default async function AdminRestaurantLayout({ children, params }: LayoutProps<"/[locale]/admin/restaurants/[id]">) {
  const { id } = await params;
  const user = await requireRole(["admin", "designer"]);
  const data = await loadRestaurantPage(user, id);
  return (
    <div className="space-y-6">
      <RestaurantHeader data={data} base={`/admin/restaurants/${id}`} />
      {children}
    </div>
  );
}
