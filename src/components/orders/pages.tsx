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
import { NewStaffOrder } from "@/components/team/new-order";
import { staffOrderPicker } from "@/components/team/pages";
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

/** What the board needs: the owner pages pass PageData, the team area passes its own access data. */
export type OrdersPanelData = Pick<PageData, "restaurant" | "staff" | "features" | "state" | "plan" | "menu">;

/** Live orders board and tabs. Staff always; the owner and team members only with a plan that includes ordering. */
export async function OrdersPanel({ data }: { data: OrdersPanelData }) {
  const canAct = data.staff || (data.features.ordering && isOnline(data.state));
  if (!canAct) return planNotice();
  const [board, tables, picker] = await Promise.all([getBoard(data.restaurant.id), listTables(data.restaurant.id), staffOrderPicker(data)]);
  const settings = orderingSettings(data.restaurant);
  const activeTables = tables.filter((t) => t.active);
  return (
    <TicketPrintProvider restaurantId={data.restaurant.id} autoPrintKitchen={settings.autoPrintKitchen}>
      <div className="space-y-8">
        <div className="space-y-4">
          <div className="flex justify-end">
            <NewStaffOrder restaurantId={data.restaurant.id} tables={activeTables.map((t) => ({ id: t.id, label: t.label, area: t.area }))} {...picker} />
          </div>
          <StaffOrders
            restaurantId={data.restaurant.id}
            initial={board}
            tables={tables.map((t) => ({ id: t.id, label: t.label, area: t.area }))}
            canAct={canAct}
            selfService={settings.selfService}
          />
        </div>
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
