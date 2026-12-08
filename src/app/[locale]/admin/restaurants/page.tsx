import { and, asc, eq, isNull } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SubscriptionStateBadge } from "@/components/restaurants/state-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { clients, users } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { listRestaurantsAdmin } from "@/server/menus";
import { CreateRestaurantForm } from "./create-restaurant-form";

export const metadata = { title: "Restaurants" };

export default async function AdminRestaurantsPage({ params }: PageProps<"/[locale]/admin/restaurants">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin", "designer"]);
  const t = await getTranslations("restaurants");
  const ts = await getTranslations("subscriptions");
  const [rows, clientRows] = await Promise.all([
    listRestaurantsAdmin(),
    db
      .select({ id: users.id, name: users.name, email: users.email, company: clients.companyName })
      .from(users)
      .leftJoin(clients, eq(clients.userId, users.id))
      .where(and(eq(users.role, "client"), isNull(clients.deletedAt)))
      .orderBy(asc(users.name)),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <CreateRestaurantForm clients={clientRows.map((c) => ({ id: c.id, label: `${c.company ?? c.name} — ${c.email}` }))} />
      </div>
      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("name")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("owner")}</TableHead>
              <TableHead>{ts("plan")}</TableHead>
              <TableHead>{ts("status")}</TableHead>
              <TableHead className="hidden md:table-cell">{ts("endsOn")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">{t("empty")}</TableCell></TableRow>
            ) : rows.map(({ r, ownerName, subscription, state }) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/admin/restaurants/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                  <div className="text-xs text-muted-foreground">/m/{r.slug}</div>
                </TableCell>
                <TableCell className="hidden sm:table-cell">{ownerName}</TableCell>
                <TableCell>{subscription ? `${ts(`plans.${subscription.plan}`)}${subscription.trial ? ` · ${ts("trial")}` : ""}` : "—"}</TableCell>
                <TableCell><SubscriptionStateBadge state={state} /></TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{subscription?.endsOn ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
