import "server-only";
import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { PageData } from "@/components/restaurants/pages";
import { appUrl } from "@/lib/env";
import { isOnline } from "@/lib/subscription";
import { getBoard, listTables, orderingSettings } from "@/server/menu-orders";
import { StaffOrders } from "./staff-orders";
import { TablesManager } from "./tables-manager";

const planNotice = async () => {
  const t = await getTranslations("tables");
  return (
    <Alert>
      <AlertDescription>{t("planNotice")}</AlertDescription>
    </Alert>
  );
};

/** Live orders board and tabs. Staff always; the owner only with a plan that includes ordering. */
export async function OrdersPanel({ data }: { data: PageData }) {
  const canAct = data.staff || (data.features.ordering && isOnline(data.state));
  if (!canAct) return planNotice();
  const [board, tables] = await Promise.all([getBoard(data.restaurant.id), listTables(data.restaurant.id)]);
  return (
    <StaffOrders
      restaurantId={data.restaurant.id}
      initial={board}
      tables={tables.map((t) => ({ id: t.id, label: t.label, area: t.area }))}
      canAct={canAct}
      selfService={orderingSettings(data.restaurant).selfService}
    />
  );
}

/** Tables, QR codes and ordering settings. */
export async function TablesPanel({ data }: { data: PageData }) {
  const canEdit = data.staff || (data.features.ordering && isOnline(data.state));
  const tables = await listTables(data.restaurant.id);
  return (
    <TablesManager
      restaurantId={data.restaurant.id}
      slug={data.restaurant.slug}
      baseUrl={appUrl()}
      tables={tables.map((t) => ({ id: t.id, label: t.label, area: t.area, active: t.active, token: t.token, openTabId: t.openTabId }))}
      settings={orderingSettings(data.restaurant)}
      canEdit={canEdit}
      planIncludesOrdering={data.features.ordering}
    />
  );
}
