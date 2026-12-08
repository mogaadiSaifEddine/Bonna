import "server-only";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { PageData } from "@/components/restaurants/pages";
import type { SessionUser } from "@/lib/auth/session";
import { appUrl } from "@/lib/env";
import { isOnline, todayInTunis } from "@/lib/subscription";
import { getBoard, listTables, orderingSettings } from "@/server/menu-orders";
import { listTemplates, templateView } from "@/server/templates";
import { OrdersExport, TicketPrintProvider } from "./print-tickets";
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
  const settings = orderingSettings(data.restaurant);
  return (
    <TicketPrintProvider restaurantId={data.restaurant.id} autoPrintKitchen={settings.autoPrintKitchen}>
      <div className="space-y-8">
        <StaffOrders
          restaurantId={data.restaurant.id}
          initial={board}
          tables={tables.map((t) => ({ id: t.id, label: t.label, area: t.area }))}
          canAct={canAct}
          selfService={settings.selfService}
        />
        <OrdersExport restaurantId={data.restaurant.id} today={todayInTunis()} />
      </div>
    </TicketPrintProvider>
  );
}

/** Tables, QR codes and ordering settings. */
export async function TablesPanel({ data, user }: { data: PageData; user: SessionUser }) {
  const canEdit = data.staff || (data.features.ordering && isOnline(data.state));
  const locale = await getLocale();
  const [tables, qrTemplates] = await Promise.all([listTables(data.restaurant.id), listTemplates("qr", user)]);
  return (
    <TablesManager
      restaurantId={data.restaurant.id}
      slug={data.restaurant.slug}
      baseUrl={appUrl()}
      tables={tables.map((t) => ({ id: t.id, label: t.label, area: t.area, active: t.active, token: t.token, openTabId: t.openTabId }))}
      settings={orderingSettings(data.restaurant)}
      canEdit={canEdit}
      planIncludesOrdering={data.features.ordering}
      qrTemplates={qrTemplates.map((x) => ({ id: x.id, name: templateView(x, user, locale).name }))}
      hasLogo={!!data.restaurant.logoUploadId}
    />
  );
}
