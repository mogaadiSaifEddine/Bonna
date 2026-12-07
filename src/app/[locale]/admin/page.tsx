import { count, isNull } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { StatusBadge } from "@/components/orders/status-badge";
import { db } from "@/db";
import { ORDER_STATUSES, orders } from "@/db/schema";
import { requireRole } from "@/lib/auth/session";

export default async function AdminDashboard({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin", "designer"], "/admin");
  const t = await getTranslations("admin");

  const rows = await db
    .select({ status: orders.status, n: count() })
    .from(orders)
    .where(isNull(orders.deletedAt))
    .groupBy(orders.status);
  const byStatus = new Map(rows.map((r) => [r.status, r.n]));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("dashboard")}</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {ORDER_STATUSES.map((s) => (
          <div key={s} className="rounded-xl border p-4">
            <StatusBadge status={s} />
            <div className="mt-2 text-2xl font-semibold tabular-nums">{byStatus.get(s) ?? 0}</div>
          </div>
        ))}
      </section>
    </div>
  );
}
