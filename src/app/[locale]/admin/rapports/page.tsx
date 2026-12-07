import { Download } from "lucide-react";
import { getFormatter, getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { Link } from "@/i18n/navigation";
import { ordersByRestaurant, ordersSummary, parseRange, receivables, revenueByMonth, topProducts } from "@/server/reports";

export const metadata = { title: "Rapports" };

// Categorical slots 1–2 of the validated dataviz palette (light mode).
const SERIES = { orders: "#257de0", subscriptions: "#f47230" } as const;

export default async function ReportsPage({ params, searchParams }: PageProps<"/[locale]/admin/rapports">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const range = parseRange(await searchParams);
  const t = await getTranslations("reports");
  const f = await getFormatter();
  const loc = await getLocale();
  const [months, summary, top, due, byRestaurant] = await Promise.all([revenueByMonth(range), ordersSummary(range), topProducts(range), receivables(), ordersByRestaurant(range)]);
  const cashIn = months.reduce((s, m) => s + m.total, 0);
  const max = Math.max(1, ...months.map((m) => m.total));
  const monthLabel = (m: string) => f.dateTime(new Date(`${m}-15T12:00:00`), { month: "short", year: "2-digit" });
  const W = 600, H = 180, bw = W / Math.max(months.length, 1), gap = 2;

  const tiles = [
    { label: t("cashIn"), value: money(cashIn) },
    { label: t("booked"), value: money(summary.booked) },
    { label: t("orders"), value: f.number(summary.orders - summary.cancelled) },
    { label: t("average"), value: money(summary.average) },
    { label: t("receivables"), value: money(due.pending) },
    { label: t("cancelled"), value: f.number(summary.cancelled) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <form className="flex flex-wrap items-end gap-2" method="get">
          <div className="space-y-1"><Label htmlFor="from">{t("from")}</Label><Input id="from" name="from" type="date" defaultValue={range.from} /></div>
          <div className="space-y-1"><Label htmlFor="to">{t("to")}</Label><Input id="to" name="to" type="date" defaultValue={range.to} /></div>
          <Button type="submit" variant="outline">{t("apply")}</Button>
          <Button asChild>
            <a href={`/api/reports/payments?from=${range.from}&to=${range.to}`}><Download className="size-4" /> {t("csv")}</a>
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border p-3">
            <div className="text-xl font-semibold tabular-nums">{x.value}</div>
            <div className="text-xs text-muted-foreground">{x.label}</div>
          </div>
        ))}
      </div>

      <figure className="space-y-2 rounded-xl border p-4">
        <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
          {t("monthly")}
          <span className="flex gap-4 text-xs font-normal">
            {(["orders", "subscriptions"] as const).map((k) => (
              <span key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ backgroundColor: SERIES[k] }} />{t(`series.${k}`)}</span>
            ))}
          </span>
        </figcaption>
        {months.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">{t("empty")}</p> : (
          <>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("monthly")} style={{ direction: "ltr" }}>
              <line x1={0} x2={W} y1={H} y2={H} className="stroke-border" />
              {months.map((m, i) => {
                const x = i * bw + gap / 2, w = Math.min(bw - gap, 48), cx = x + (bw - gap - w) / 2;
                const hO = (m.orders / max) * (H - 6), hS = (m.subscriptions / max) * (H - 6);
                return (
                  <g key={m.month}>
                    <rect x={i * bw} y={0} width={bw} height={H} fill="transparent">
                      <title>{`${monthLabel(m.month)} — ${t("series.orders")}: ${money(m.orders)} · ${t("series.subscriptions")}: ${money(m.subscriptions)}`}</title>
                    </rect>
                    {hO > 0 ? <rect className="pointer-events-none" x={cx} y={H - hO} width={w} height={hO} fill={SERIES.orders} /> : null}
                    {hS > 0 ? <rect className="pointer-events-none" x={cx} y={H - hO - hS - (hO > 0 ? gap : 0)} width={w} height={hS} rx={3} fill={SERIES.subscriptions} /> : null}
                  </g>
                );
              })}
            </svg>
            <div className="flex text-xs text-muted-foreground" dir="ltr">
              {months.map((m) => <span key={m.month} className="flex-1 text-center">{monthLabel(m.month)}</span>)}
            </div>
          </>
        )}
      </figure>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border">
          <h2 className="p-3 font-medium">{t("byMonth")}</h2>
          <Table>
            <TableHeader><TableRow><TableHead>{t("month")}</TableHead><TableHead className="text-end">{t("series.orders")}</TableHead><TableHead className="text-end">{t("series.subscriptions")}</TableHead><TableHead className="text-end">{t("total")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {months.map((m) => (
                <TableRow key={m.month}>
                  <TableCell>{monthLabel(m.month)}</TableCell>
                  <TableCell className="text-end tabular-nums">{money(m.orders)}</TableCell>
                  <TableCell className="text-end tabular-nums">{money(m.subscriptions)}</TableCell>
                  <TableCell className="text-end font-medium tabular-nums">{money(m.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter><TableRow><TableCell colSpan={3}>{t("total")}</TableCell><TableCell className="text-end tabular-nums">{money(cashIn)}</TableCell></TableRow></TableFooter>
          </Table>
        </section>
        <section className="rounded-xl border">
          <h2 className="p-3 font-medium">{t("topProducts")}</h2>
          <Table>
            <TableHeader><TableRow><TableHead>{t("product")}</TableHead><TableHead className="text-end">{t("quantity")}</TableHead><TableHead className="text-end">{t("revenue")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {top.map((p, i) => (
                <TableRow key={i}>
                  <TableCell>{lt(p.name, loc)}</TableCell>
                  <TableCell className="text-end tabular-nums">{f.number(p.quantity)}</TableCell>
                  <TableCell className="text-end tabular-nums">{money(p.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>
      <section className="rounded-xl border">
        <h2 className="p-3 font-medium">{t("byRestaurant")}</h2>
        <Table>
          <TableHeader><TableRow><TableHead>{t("restaurant")}</TableHead><TableHead className="text-end">{t("orders")}</TableHead><TableHead className="text-end">{t("booked")}</TableHead></TableRow></TableHeader>
          <TableBody>
            {byRestaurant.length === 0 ? (
              <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">{t("empty")}</TableCell></TableRow>
            ) : byRestaurant.map((r) => (
              <TableRow key={r.id}>
                <TableCell><Link href={`/admin/restaurants/${r.id}`} className="hover:underline">{r.name}</Link></TableCell>
                <TableCell className="text-end tabular-nums">{f.number(r.orders)}</TableCell>
                <TableCell className="text-end tabular-nums">{money(r.value)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </div>
  );
}
