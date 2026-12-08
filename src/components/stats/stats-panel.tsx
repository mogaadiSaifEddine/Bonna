import "server-only";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { UpgradeHint } from "@/components/restaurants/pages";
import type { SessionUser } from "@/lib/auth/session";
import { PLAN_FEATURES, type MenuPlan } from "@/lib/menu-plans";
import { addDaysStr, statsRange, type StatsPeriod } from "@/lib/restaurant-stats";
import { currentSubscription } from "@/server/menus";
import { orderStatsForRestaurant, restaurantStatsAccess, scanStatsForRestaurant } from "@/server/restaurant-stats";
import { OrdersSection, PeriodSelector, ScanHeatmapSection, ScansSection } from "./restaurant-stats";

/** Statistiques tab, shared by /compte and /admin restaurant routes. */
export async function StatsPanel({ user, restaurantId, base, period }: { user: SessionUser; restaurantId: string; base: string; period: StatsPeriod }) {
  const restaurant = await restaurantStatsAccess(user, restaurantId);
  if (!restaurant) notFound();
  const t = await getTranslations("restaurantStats");
  const f = await getFormatter();
  const subscription = await currentSubscription(restaurant.id);
  const plan: MenuPlan = subscription?.plan ?? "basic";
  const range = statsRange(period);
  const [scans, orders] = await Promise.all([scanStatsForRestaurant(restaurant.id, range), orderStatsForRestaurant(restaurant.id, range)]);
  // Keep showing order history after a downgrade.
  const showOrders = PLAN_FEATURES[plan].ordering || orders.current.orders + orders.previous.orders > 0;
  const fmt = (day: string) => f.dateTime(new Date(`${day}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">
            <bdi>{fmt(range.firstDay)} – {fmt(range.lastDay)}</bdi>
            {" · "}
            {t("comparedTo", { range: `${fmt(range.prevFirstDay)} – ${fmt(addDaysStr(range.firstDay, -1))}` })}
          </p>
        </div>
        <PeriodSelector base={base} period={period} />
      </div>
      <ScansSection scans={scans} range={range} />
      {showOrders ? (
        <OrdersSection orders={orders} />
      ) : (
        <>
          <ScanHeatmapSection scans={scans} />
          <UpgradeHint message={t("orderingHint")} />
        </>
      )}
    </div>
  );
}
