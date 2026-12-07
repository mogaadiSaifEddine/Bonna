import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { clients, orders, restaurants, users } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { money } from "@/lib/money";
import { waLink } from "@/lib/whatsapp";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ params, searchParams }: PageProps<"/[locale]/admin/clients">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("clientsAdmin");
  const q = String((await searchParams).q ?? "").trim().slice(0, 80);
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await db
    .select({
      id: clients.id,
      name: users.name,
      email: users.email,
      phone: clients.phone,
      whatsapp: clients.whatsapp,
      company: clients.companyName,
      createdAt: clients.createdAt,
      orders: sql<number>`(select count(*) from ${orders} o where o.client_id = ${clients.id} and o.deleted_at is null)`.mapWith(Number),
      spent: sql<number>`(select coalesce(sum(o.total_millimes), 0) from ${orders} o where o.client_id = ${clients.id} and o.deleted_at is null and o.status <> 'cancelled')`.mapWith(Number),
      restaurants: sql<string | null>`(select string_agg(r.name, ', ') from ${restaurants} r where r.client_id = ${clients.id} and r.deleted_at is null)`,
      lastOrder: sql<string | null>`(select o.id from ${orders} o where o.client_id = ${clients.id} and o.deleted_at is null order by o.created_at desc limit 1)`,
    })
    .from(clients)
    .innerJoin(users, eq(users.id, clients.userId))
    .where(and(isNull(clients.deletedAt), q ? or(ilike(users.name, like), ilike(users.email, like), ilike(clients.phone, like), ilike(clients.companyName, like)) : undefined))
    .orderBy(desc(clients.createdAt))
    .limit(200);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <form method="get"><Input name="q" defaultValue={q} placeholder={t("search")} aria-label={t("search")} className="w-64" /></form>
      </div>
      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("client")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("restaurants")}</TableHead>
              <TableHead className="text-end">{t("orders")}</TableHead>
              <TableHead className="text-end">{t("spent")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">{t("empty")}</TableCell></TableRow> : rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <div className="font-medium">{c.company ?? c.name}</div>
                  <div className="text-xs text-muted-foreground">{c.email}{c.phone ? ` · ${c.phone}` : ""}</div>
                </TableCell>
                <TableCell className="hidden md:table-cell text-sm">{c.restaurants ?? "—"}</TableCell>
                <TableCell className="text-end tabular-nums">{c.orders}</TableCell>
                <TableCell className="text-end tabular-nums">{money(c.spent)}</TableCell>
                <TableCell className="space-x-3 text-end whitespace-nowrap text-sm">
                  {c.whatsapp || c.phone ? <a className="text-primary underline" target="_blank" rel="noopener" href={waLink("", c.whatsapp ?? c.phone)}>WhatsApp</a> : null}
                  {c.lastOrder ? <Link className="underline" href={`/admin/commandes?q=${encodeURIComponent(c.email)}`}>{t("viewOrders")}</Link> : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
