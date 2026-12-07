import { and, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { StatusBadge } from "@/components/orders/status-badge";
import { Input } from "@/components/ui/input";
import { db } from "@/db";
import { ORDER_STATUSES, orders, users, type OrderStatus } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

export default async function AdminOrdersPage({ params, searchParams }: PageProps<"/[locale]/admin/commandes">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"], "/admin/commandes");
  const sp = await searchParams;
  const status = ORDER_STATUSES.includes(sp.status as OrderStatus) ? (sp.status as OrderStatus) : null;
  const qText = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const mine = sp.mine === "1";
  const t = await getTranslations();
  const f = await getFormatter();

  const where: SQL[] = [isNull(orders.deletedAt)];
  if (status) where.push(eq(orders.status, status));
  if (mine) where.push(eq(orders.assignedDesignerId, user.id));
  if (qText) {
    const like = `%${qText.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    where.push(or(ilike(orders.number, like), ilike(orders.contactName, like), ilike(orders.contactPhone, like), ilike(orders.contactEmail, like))!);
  }
  const rows = await db
    .select({ id: orders.id, number: orders.number, status: orders.status, name: orders.contactName, total: orders.totalMillimes, createdAt: orders.createdAt, designer: users.name })
    .from(orders)
    .leftJoin(users, eq(users.id, orders.assignedDesignerId))
    .where(and(...where))
    .orderBy(desc(orders.createdAt))
    .limit(200);

  const href = (s: string | null) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (qText) p.set("q", qText);
    if (mine) p.set("mine", "1");
    const qs = p.toString();
    return `/admin/commandes${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("adminOrders.title")}</h1>
      <form className="flex flex-wrap gap-2" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        <Input name="q" defaultValue={qText} placeholder={t("adminOrders.search")} className="max-w-xs" />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={mine} /> {t("adminOrders.assignMe")}
        </label>
      </form>
      <nav className="flex gap-1 overflow-x-auto pb-1 text-sm">
        <Link href={href(null)} className={cn("rounded-full border px-3 py-1 whitespace-nowrap", !status && "bg-primary text-primary-foreground")}>
          {t("adminOrders.all")}
        </Link>
        {ORDER_STATUSES.map((s) => (
          <Link key={s} href={href(s)} className={cn("rounded-full border px-3 py-1 whitespace-nowrap", status === s && "bg-primary text-primary-foreground")}>
            {t(`status.${s}`)}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("adminOrders.none")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="p-3 text-start font-medium">{t("adminOrders.number")}</th>
                <th className="p-3 text-start font-medium">{t("adminOrders.client")}</th>
                <th className="hidden p-3 text-start font-medium sm:table-cell">{t("adminOrders.date")}</th>
                <th className="hidden p-3 text-start font-medium md:table-cell">{t("adminOrders.designer")}</th>
                <th className="p-3 text-end font-medium">{t("adminOrders.total")}</th>
                <th className="p-3 text-start font-medium">{t("adminOrders.status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="border-t hover:bg-muted/30">
                  <td className="p-3 font-medium"><Link href={`/admin/commandes/${o.id}`} className="text-primary hover:underline">{o.number}</Link></td>
                  <td className="p-3">{o.name}</td>
                  <td className="hidden p-3 sm:table-cell">{f.dateTime(o.createdAt, { dateStyle: "short" })}</td>
                  <td className="hidden p-3 md:table-cell">{o.designer ?? <span className="text-muted-foreground">{t("adminOrders.unassigned")}</span>}</td>
                  <td className="p-3 text-end tabular-nums">{money(o.total)}</td>
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
