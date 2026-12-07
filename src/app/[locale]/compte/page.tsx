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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t("welcome", { name: user.name })}</h1>
        <SignOutButton />
      </div>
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
