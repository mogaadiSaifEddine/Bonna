import { desc, eq, isNull, and } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { StatusBadge } from "@/components/orders/status-badge";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { Link, redirect } from "@/i18n/navigation";
import { isStaff, requireUser } from "@/lib/auth/session";
import { money } from "@/lib/money";
import { getClientForUser } from "@/server/clients";
import { TRIAL_DAYS } from "@/lib/trial";
import { waLink } from "@/lib/whatsapp";
import { contactWhatsapp } from "@/server/contact";
import { listRestaurantsForClientUser } from "@/server/menus";
import { selfServeStatus } from "@/server/trial";
import { CreateRestaurantCard } from "./create-restaurant-card";
import { listMembershipsForUser } from "@/server/team";

export const metadata = { robots: { index: false } };

export default async function AccountPage({ params }: PageProps<"/[locale]/compte">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser("/compte");
  if (isStaff(user)) redirect({ href: "/admin", locale: locale as "fr" });

  const t = await getTranslations("account");
  const client = await getClientForUser(user.id);
  const rows = client
    ? await db
        .select({ id: orders.id, number: orders.number, status: orders.status, total: orders.totalMillimes, createdAt: orders.createdAt })
        .from(orders)
        .where(and(eq(orders.clientId, client.id), isNull(orders.deletedAt)))
        .orderBy(desc(orders.createdAt))
    : [];

  const [myRestaurants, selfServe, memberships] = await Promise.all([
    listRestaurantsForClientUser(user.id),
    selfServeStatus(user.id),
    listMembershipsForUser(user.id),
  ]);
  // Team-only accounts (waiters, managers) land on their restaurant's orders board.
  if (memberships.length > 0 && myRestaurants.length === 0 && rows.length === 0) {
    redirect({ href: `/compte/service/${memberships[0].restaurantId}`, locale: locale as "fr" });
  }
  const ts = await getTranslations("selfServe");
  const tt = await getTranslations("team");
  const wa = selfServe.canCreate ? null : await contactWhatsapp();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t("welcome", { name: user.name })}</h1>
        <SignOutButton />
      </div>
      {myRestaurants.length > 0 ? (
        <section>
          <h2 className="mb-3 font-medium">{t("restaurants")}</h2>
          <ul className="divide-y rounded-xl border">
            {myRestaurants.map((r) => (
              <li key={r.id}>
                <Link href={`/compte/restaurants/${r.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50">
                  <span className="font-medium">{r.name}</span>
                  <span className="text-sm text-primary">{t("manageMenu")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {selfServe.canCreate ? (
        <CreateRestaurantCard trialAvailable={selfServe.trialAvailable} trialDays={TRIAL_DAYS} />
      ) : wa ? (
        <p className="text-sm text-muted-foreground">
          {ts("moreRestaurants")}{" "}
          <a className="font-medium text-primary underline" href={waLink(ts("moreRestaurantsMessage"), wa)} target="_blank" rel="noopener">{ts("contactUs")}</a>
        </p>
      ) : null}
      {memberships.length > 0 ? (
        <section>
          <h2 className="mb-3 font-medium">{tt("myTeams")}</h2>
          <ul className="divide-y rounded-xl border">
            {memberships.map((m) => (
              <li key={m.restaurantId}>
                <Link href={`/compte/service/${m.restaurantId}`} className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50">
                  <span className="font-medium">{m.name}</span>
                  <span className="text-sm text-primary">{tt(`roles.${m.role}`)} · {tt("openBoard")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h2 className="mb-3 font-medium">{t("orders")}</h2>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t("noOrders")}</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {rows.map((o) => (
              <li key={o.id}>
                <Link href={`/suivi/${o.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50">
                  <div>
                    <div className="font-medium">{o.number}</div>
                    <div className="text-sm text-muted-foreground">{money(o.total)}</div>
                  </div>
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
