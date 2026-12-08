import "server-only";
import { and, count, desc, eq, gte, isNotNull, notInArray, sql, sum } from "drizzle-orm";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { db } from "@/db";
import { menuOrderItems, menuOrders } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { loose } from "@/lib/i18n-dynamic";
import { PLAN_FEATURES, type MenuPlan } from "@/lib/menu-plans";
import { resolveItemPrice, tunisMinutes } from "@/lib/menu-orders";
import { money } from "@/lib/money";
import { isOnline, todayInTunis, addDays } from "@/lib/subscription";
import { can, type OpsCapability } from "@/lib/team";
import { currentSubscription, ensureMenu, getMenuTree, subState, type Menu, type Restaurant, type Translations } from "@/server/menus";
import { listRestaurantActivity, listTeam, restaurantOpsRole } from "@/server/team";
import { AvailabilityList } from "./availability-list";
import { TeamManager } from "./team-manager";

/* -------------------------------------------------------------------------- */
/* Team area (/compte/service/[id]): access + data                            */
/* -------------------------------------------------------------------------- */

/** Loads a team-area page; 404 unless the user has the capability in this restaurant. */
export async function loadTeamPage(user: SessionUser, id: string, capability: OpsCapability) {
  const access = await restaurantOpsRole(user, id);
  if (!access || !can(access.role, capability)) notFound();
  const subscription = await currentSubscription(id);
  const plan: MenuPlan = subscription?.plan ?? "basic";
  const state = subState(subscription);
  const menu = await ensureMenu(id);
  return { restaurant: access.restaurant, role: access.role, plan, state, staff: access.role === "platform", features: PLAN_FEATURES[plan], menu };
}

export type TeamPageData = Awaited<ReturnType<typeof loadTeamPage>>;

const pickName = (t: Translations, locale: string, fallback: string) =>
  t[locale]?.name ?? t[fallback]?.name ?? Object.values(t)[0]?.name ?? "—";

/** Menu data for the "New order" picker: names in the UI language, indicative current prices. */
export async function staffOrderPicker(data: { restaurant: Restaurant; plan: MenuPlan; menu?: Menu }) {
  const locale = await getLocale();
  const menu = data.menu ?? (await ensureMenu(data.restaurant.id));
  const tree = await getMenuTree(menu.id, { publicOnly: true });
  const now = new Date();
  const nowMin = tunisMinutes(now);
  const windows = { lunch: { start: menu.lunchStart, end: menu.lunchEnd }, dinner: { start: menu.dinnerStart, end: menu.dinnerEnd } };
  return {
    categories: tree.map((c) => ({ id: c.id, name: pickName(c.t, locale, menu.defaultLanguage) })),
    items: tree.flatMap((c) =>
      c.items.map((i) => ({
        id: i.id,
        categoryId: c.id,
        name: pickName(i.t, locale, menu.defaultLanguage),
        priceMillimes: resolveItemPrice(
          { regular: i.priceMillimes, lunch: i.priceLunchMillimes, dinner: i.priceDinnerMillimes },
          windows,
          { timePrices: PLAN_FEATURES[data.plan].timePrices, nowMin },
        ),
        available: i.available && (!i.unavailableUntil || new Date(i.unavailableUntil) <= now),
      })),
    ),
  };
}

async function PlanNotice() {
  const t = await getTranslations("tables");
  return (
    <Alert>
      <AlertDescription>{t("planNotice")}</AlertDescription>
    </Alert>
  );
}

/* -------------------------------------------------------------------------- */
/* Managers: availability                                                     */
/* -------------------------------------------------------------------------- */

export async function AvailabilityPanel({ data }: { data: TeamPageData }) {
  const locale = await getLocale();
  const tree = await getMenuTree(data.menu.id);
  return (
    <AvailabilityList
      restaurantId={data.restaurant.id}
      categories={tree.map((c) => ({
        id: c.id,
        name: pickName(c.t, locale, data.menu.defaultLanguage),
        active: c.active,
        items: c.items.map((i) => ({ id: i.id, name: pickName(i.t, locale, data.menu.defaultLanguage), available: i.available && !i.unavailableUntil })),
      }))}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Managers: order statistics                                                 */
/* -------------------------------------------------------------------------- */

const NOT_COUNTED = ["rejected", "cancelled"] as const;
/** Tunisia is UTC+1 all year (no DST). */
const tunisMidnight = (day: string) => new Date(`${day}T00:00:00+01:00`);

async function periodStats(restaurantId: string, from: Date) {
  const where = and(eq(menuOrders.restaurantId, restaurantId), gte(menuOrders.createdAt, from), notInArray(menuOrders.status, [...NOT_COUNTED]));
  const [[totals], [staffEntered]] = await Promise.all([
    db.select({ orders: count(), revenue: sum(menuOrders.totalMillimes) }).from(menuOrders).where(where),
    db.select({ n: count() }).from(menuOrders).where(and(where, isNotNull(menuOrders.createdByUserId))),
  ]);
  const orders = Number(totals?.orders ?? 0);
  const revenue = Number(totals?.revenue ?? 0);
  return { orders, revenue, average: orders ? Math.round(revenue / orders) : 0, staffEntered: Number(staffEntered?.n ?? 0) };
}

export async function StatsPanel({ data }: { data: TeamPageData }) {
  if (!data.staff && !(data.features.ordering && isOnline(data.state))) return <PlanNotice />;
  const t = await getTranslations("team");
  const id = data.restaurant.id;
  const today = todayInTunis();
  const weekStart = tunisMidnight(addDays(today, -6));
  const [day, week, top] = await Promise.all([
    periodStats(id, tunisMidnight(today)),
    periodStats(id, weekStart),
    db
      .select({ name: menuOrderItems.name, qty: sql<number>`sum(${menuOrderItems.quantity})::int` })
      .from(menuOrderItems)
      .innerJoin(menuOrders, eq(menuOrders.id, menuOrderItems.orderId))
      .where(and(eq(menuOrders.restaurantId, id), gte(menuOrders.createdAt, weekStart), notInArray(menuOrders.status, [...NOT_COUNTED])))
      .groupBy(menuOrderItems.name)
      .orderBy(desc(sql`sum(${menuOrderItems.quantity})`))
      .limit(8),
  ]);
  const cards = (s: typeof day) => [
    { label: t("stats.orders"), value: String(s.orders) },
    { label: t("stats.revenue"), value: money(s.revenue) },
    { label: t("stats.average"), value: money(s.average) },
    { label: t("stats.staffEntered"), value: String(s.staffEntered) },
  ];
  return (
    <div className="space-y-6">
      {([["today", day], ["week", week]] as const).map(([key, s]) => (
        <section key={key} className="space-y-2">
          <h2 className="text-lg font-semibold">{t(`stats.${key}`)}</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {cards(s).map((c) => (
              <div key={c.label} className="rounded-xl border bg-background p-3">
                <dt className="text-xs text-muted-foreground">{c.label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{c.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("stats.topItems")}</h2>
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("stats.empty")}</p>
        ) : (
          <ol className="divide-y rounded-xl border bg-background">
            {top.map((r, i) => (
              <li key={r.name} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span><span className="me-2 text-muted-foreground tabular-nums">{i + 1}.</span>{r.name}</span>
                <span className="font-semibold tabular-nums">× {r.qty}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs text-muted-foreground">{t("stats.note")}</p>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Owner / platform staff: the "Team" tab of the restaurant page              */
/* -------------------------------------------------------------------------- */

export async function TeamPanel({ data }: { data: { restaurant: Restaurant; staff: boolean; plan: MenuPlan; state: ReturnType<typeof subState> } }) {
  const t = await getTranslations("team");
  const f = await getFormatter();
  const canAdd = data.staff || (PLAN_FEATURES[data.plan].ordering && isOnline(data.state));
  const [members, activity] = await Promise.all([listTeam(data.restaurant.id), listRestaurantActivity(data.restaurant.id)]);
  const label = (a: string) => (loose(t).has(`activity.${a}`) ? loose(t)(`activity.${a}`) : a);
  return (
    <div className="space-y-8">
      {!canAdd ? <PlanNotice /> : null}
      <TeamManager restaurantId={data.restaurant.id} members={members} canAdd={canAdd} />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("activityTitle")}</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("activityEmpty")}</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-background text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-3">
                <span className="tabular-nums text-muted-foreground">{f.dateTime(a.at, { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" })}</span>
                <span className="font-medium">{a.actor ?? t("deletedUser")}</span>
                <span>{label(a.action)}</span>
                {a.ref ? <span className="text-muted-foreground">{a.ref}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
