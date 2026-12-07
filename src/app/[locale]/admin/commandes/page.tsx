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
  const board = sp.view === "board";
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
    .limit(board ? 400 : 200);

  const COLUMNS: { key: string; statuses: OrderStatus[] }[] = [
    { key: "toDesign", statuses: ["brief_received", "in_design", "changes_requested"] },
    { key: "awaitingClient", statuses: ["proof_sent"] },
    { key: "payment", statuses: ["approved", "deposit_pending"] },
    { key: "toPrint", statuses: ["deposit_paid", "printing"] },
    { key: "shipping", statuses: ["shipped"] },
    { key: "done", statuses: ["delivered", "completed"] },
  ];
  const viewHref = (v: "list" | "board") => {
    const p = new URLSearchParams();
    if (qText) p.set("q", qText);
    if (mine) p.set("mine", "1");
    if (v === "board") p.set("view", "board");
    return `/admin/commandes${p.toString() ? `?${p}` : ""}`;
  };

  const href = (s: string | null) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (qText) p.set("q", qText);
    if (mine) p.set("mine", "1");
    if (board) p.set("view", "board");
    const qs = p.toString();
    return `/admin/commandes${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("adminOrders.title")}</h1>
        <div className="flex gap-1 text-sm" role="group" aria-label={t("adminOrders.view")}>
          <Link href={viewHref("list")} aria-current={!board ? "true" : undefined} className={cn("rounded-full border px-3 py-1", !board && "bg-primary text-primary-foreground")}>{t("adminOrders.list")}</Link>
          <Link href={viewHref("board")} aria-current={board ? "true" : undefined} className={cn("rounded-full border px-3 py-1", board && "bg-primary text-primary-foreground")}>{t("adminOrders.board")}</Link>
        </div>
      </div>
      <form className="flex flex-wrap gap-2" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        {board && <input type="hidden" name="view" value="board" />}
        <Input name="q" defaultValue={qText} placeholder={t("adminOrders.search")} className="max-w-xs" />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={mine} /> {t("adminOrders.assignMe")}
        </label>
      </form>
      {board ? (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-6">
          {COLUMNS.map((col) => {
            const cards = rows.filter((o) => col.statuses.includes(o.status));
            return (
              <section key={col.key} className="min-w-52 space-y-2 rounded-xl bg-muted/40 p-2">
                <h2 className="flex items-center justify-between px-1 text-sm font-medium">
                  {t(`adminOrders.columns.${col.key}` as "adminOrders.columns.toDesign")}
                  <span className="rounded-full bg-background px-2 text-xs tabular-nums">{cards.length}</span>
                </h2>
                <ul className="space-y-2">
                  {cards.map((o) => (
                    <li key={o.id}>
                      <Link href={`/admin/commandes/${o.id}`} className="block rounded-lg border bg-background p-2.5 text-sm shadow-sm hover:border-primary">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{o.number}</span>
                          <span className="text-xs tabular-nums text-muted-foreground">{f.dateTime(o.createdAt, { dateStyle: "short" })}</span>
                        </div>
                        <div className="truncate">{o.name}</div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <StatusBadge status={o.status} className="max-w-[60%] truncate" />
                          <span className="text-xs tabular-nums">{money(o.total)}</span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">{o.designer ?? t("adminOrders.unassigned")}</div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : null}
      <nav className={cn("flex gap-1 overflow-x-auto pb-1 text-sm", board && "hidden")}>
        <Link href={href(null)} className={cn("rounded-full border px-3 py-1 whitespace-nowrap", !status && "bg-primary text-primary-foreground")}>
          {t("adminOrders.all")}
        </Link>
        {ORDER_STATUSES.map((s) => (
          <Link key={s} href={href(s)} className={cn("rounded-full border px-3 py-1 whitespace-nowrap", status === s && "bg-primary text-primary-foreground")}>
            {t(`status.${s}`)}
          </Link>
        ))}
      </nav>
      {board ? null : rows.length === 0 ? (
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
