import { and, asc, count, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { loose } from "@/lib/i18n-dynamic";
import { StatusBadge } from "@/components/orders/status-badge";
import { SubscriptionStateBadge } from "@/components/restaurants/state-badge";
import { db } from "@/db";
import { ORDER_STATUSES, orders, payments, type OrderStatus } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { money } from "@/lib/money";
import { scansThisWeek } from "@/server/links";
import { Sparkline } from "@/components/admin/sparkline";
import { cashInByDay, receivables } from "@/server/reports";
import { listSubscriptionsAdmin } from "@/server/subscriptions";

function Card({ title, count: n, href, children }: { title: string; count: number; href: string; children?: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-medium">{title}</h2>
        <Link href={href} className="text-2xl font-semibold tabular-nums hover:underline">{n}</Link>
      </div>
      {children}
    </section>
  );
}

export default async function AdminDashboard({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"], "/admin");
  const isAdmin = user.role === "admin";
  const t = await getTranslations("dashboard");
  const ta = await getTranslations("admin");
  const tm = await getTranslations("subscriptions.methods");
  const f = await getFormatter();

  const queue = (statuses: OrderStatus[]) =>
    db
      .select({ id: orders.id, number: orders.number, contact: orders.contactName, status: orders.status, updatedAt: orders.updatedAt, total: orders.totalMillimes })
      .from(orders)
      .where(and(isNull(orders.deletedAt), inArray(orders.status, statuses)))
      .orderBy(asc(orders.updatedAt))
      .limit(6);

    const stale = db
    .select({ id: orders.id, number: orders.number, contact: orders.contactName, status: orders.status, updatedAt: orders.updatedAt, total: orders.totalMillimes })
    .from(orders)
    .where(and(isNull(orders.deletedAt), notInArray(orders.status, ["delivered", "completed", "cancelled"]), sql`${orders.updatedAt} < now() - interval '3 days'`))
    .orderBy(asc(orders.updatedAt))
    .limit(6);

  const [counts, receipts, toDesign, awaitingClient, toPrint, expiring, scans, due, overdue, trend] = await Promise.all([
    db.select({ status: orders.status, n: count() }).from(orders).where(isNull(orders.deletedAt)).groupBy(orders.status),
    db
      .select({ id: payments.id, orderId: orders.id, number: orders.number, amount: payments.amountMillimes, method: payments.method, at: payments.updatedAt })
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .where(and(eq(payments.status, "submitted"), isNull(orders.deletedAt)))
      .orderBy(asc(payments.updatedAt))
      .limit(6),
    queue(["brief_received", "in_design", "changes_requested"]),
    queue(["proof_sent"]),
    queue(["deposit_paid", "printing"]),
    isAdmin ? listSubscriptionsAdmin("expiring") : Promise.resolve([]),
    scansThisWeek(),
    isAdmin ? receivables() : Promise.resolve(null),
    stale,
    isAdmin ? cashInByDay(30) : Promise.resolve(null),
  ]);
  const byStatus = new Map(counts.map((r) => [r.status, r.n]));
  const ago = (d: Date) => f.relativeTime(d);

  const orderList = (rows: Awaited<ReturnType<typeof queue>>) =>
    rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("none")}</p> : (
      <ul className="divide-y text-sm">
        {rows.map((o) => (
          <li key={o.id}>
            <Link href={`/admin/commandes/${o.id}`} className="flex items-center justify-between gap-2 py-1.5 hover:underline">
              <span className="min-w-0 truncate">{o.number} · {o.contact}</span>
              <span className="flex shrink-0 items-center gap-2"><StatusBadge status={o.status} /><span className="text-xs text-muted-foreground">{ago(o.updatedAt)}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{ta("dashboard")}</h1>
      {trend ? (
        <Link href="/admin/rapports" className="block rounded-xl border p-4 hover:bg-muted/50">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-medium">{t("trend")}</h2>
            <span className="text-xl font-semibold tabular-nums">{money(trend.reduce((a, p) => a + p.total, 0))}</span>
          </div>
          <Sparkline points={trend} label={t("trend")} format={money} />
        </Link>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {isAdmin ? (
          <Card title={t("receipts")} count={receipts.length} href="/admin/commandes?status=deposit_pending">
            {receipts.length === 0 ? <p className="text-sm text-muted-foreground">{t("none")}</p> : (
              <ul className="divide-y text-sm">
                {receipts.map((p) => (
                  <li key={p.id}>
                    <Link href={`/admin/commandes/${p.orderId}`} className="flex justify-between gap-2 py-1.5 hover:underline">
                      <span>{p.number} · {loose(tm)(p.method)}</span>
                      <span className="tabular-nums">{money(p.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}
        {overdue.length > 0 ? (
          <Card title={t("overdue")} count={overdue.length} href="/admin/commandes">
            <p className="text-xs text-muted-foreground">{t("overdueHint")}</p>
            {orderList(overdue)}
          </Card>
        ) : null}
        <Card title={t("toDesign")} count={(byStatus.get("brief_received") ?? 0) + (byStatus.get("in_design") ?? 0) + (byStatus.get("changes_requested") ?? 0)} href="/admin/commandes?status=changes_requested">
          {orderList(toDesign)}
        </Card>
        <Card title={t("awaitingClient")} count={byStatus.get("proof_sent") ?? 0} href="/admin/commandes?status=proof_sent">
          {orderList(awaitingClient)}
        </Card>
        <Card title={t("toPrint")} count={(byStatus.get("deposit_paid") ?? 0) + (byStatus.get("printing") ?? 0)} href="/admin/commandes?status=deposit_paid">
          {orderList(toPrint)}
        </Card>
        {isAdmin ? (
          <Card title={t("expiring")} count={expiring.length} href="/admin/abonnements">
            {expiring.length === 0 ? <p className="text-sm text-muted-foreground">{t("none")}</p> : (
              <ul className="divide-y text-sm">
                {expiring.slice(0, 6).map((s) => (
                  <li key={s.s.id}>
                    <Link href={`/admin/restaurants/${s.s.restaurantId}`} className="flex items-center justify-between gap-2 py-1.5 hover:underline">
                      <span>{s.restaurantName}</span>
                      <span className="flex items-center gap-2"><SubscriptionStateBadge state={s.state} /><span className="text-xs tabular-nums">{s.s.endsOn}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}
        <section className="grid grid-cols-2 gap-4">
          <Link href="/admin/liens" className="rounded-xl border p-4 hover:bg-muted/50">
            <div className="text-2xl font-semibold tabular-nums">{f.number(scans)}</div>
            <div className="text-sm text-muted-foreground">{t("scans")}</div>
          </Link>
          {due ? (
            <Link href="/admin/rapports" className="rounded-xl border p-4 hover:bg-muted/50">
              <div className="text-xl font-semibold tabular-nums">{money(due.pending)}</div>
              <div className="text-sm text-muted-foreground">{t("receivables")}</div>
            </Link>
          ) : null}
        </section>
      </div>
      <section className="space-y-2">
        <h2 className="font-medium">{t("byStatus")}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {ORDER_STATUSES.map((s) => (
            <Link key={s} href={`/admin/commandes?status=${s}`} className="rounded-xl border p-3 hover:bg-muted/50">
              <StatusBadge status={s} className="max-w-full truncate" />
              <div className="mt-2 text-2xl font-semibold tabular-nums">{byStatus.get(s) ?? 0}</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
