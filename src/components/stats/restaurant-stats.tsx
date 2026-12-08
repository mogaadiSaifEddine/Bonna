import "server-only";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { money } from "@/lib/money";
import {
  STATS_PERIODS, activeHours, averageMillimes, buildHeatmap, compare, heatLevel, peak, rate, splitDuration,
  type Comparison, type HeatRow, type StatsPeriod, type StatsRange,
} from "@/lib/restaurant-stats";
import { cn } from "@/lib/utils";
import type { RestaurantOrderStats, RestaurantScanStats } from "@/server/restaurant-stats";

type T = Awaited<ReturnType<typeof getTranslations<"restaurantStats">>>;
type F = Awaited<ReturnType<typeof getFormatter>>;

const shortDay = (f: F, day: string) => f.dateTime(new Date(`${day}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });

/* Building blocks ------------------------------------------------------------ */

export async function PeriodSelector({ base, period }: { base: string; period: StatsPeriod }) {
  const t = await getTranslations("restaurantStats");
  return (
    <nav aria-label={t("periodLabel")} className="inline-flex rounded-lg border p-0.5">
      {STATS_PERIODS.map((p) => (
        <Link
          key={p}
          href={`${base}?p=${p}`}
          aria-current={p === period ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-md px-3 text-sm sm:min-h-9",
            p === period ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("periodDays", { count: p })}
        </Link>
      ))}
    </nav>
  );
}

/** "↑ 12 %" vs previous period. `goodWhenUp=false` for rates where a rise is bad (lost orders). */
function Delta({ c, t, f, goodWhenUp = true }: { c: Comparison; t: T; f: F; goodWhenUp?: boolean }) {
  const Icon = c.trend === "up" ? ArrowUp : c.trend === "down" ? ArrowDown : Minus;
  const good = c.trend === "flat" ? null : (c.trend === "up") === goodWhenUp;
  const label = c.pct == null ? (c.current > 0 ? t("deltaNew") : t("deltaNone")) : `${c.pct > 0 ? "+" : ""}${f.number(c.pct)} %`;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs tabular-nums",
        good === true && "text-emerald-700 dark:text-emerald-400",
        good === false && "text-red-700 dark:text-red-400",
        good === null && "text-muted-foreground",
      )}
      title={t("deltaTitle", { previous: f.number(c.previous) })}
    >
      <Icon className="size-3" aria-hidden />
      <bdi>{label}</bdi>
    </span>
  );
}

function Tile({ label, value, delta, hint }: { label: string; value: string; delta?: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl"><bdi>{value}</bdi></div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {delta}
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
    </div>
  );
}

/** Single-series daily bars (one hue, no legend), native tooltips, table fallback. */
function DailyBars({ title, series, format, t, f }: {
  title: string; series: { day: string; v: number }[]; format: (n: number) => string; t: T; f: F;
}) {
  const max = Math.max(1, ...series.map((d) => d.v));
  const W = 600, H = 140, gap = series.length > 40 ? 1 : 2, bw = W / series.length;
  const ticks = [0, Math.floor(series.length / 2), series.length - 1];
  return (
    <figure className="rounded-xl border p-3">
      <figcaption className="mb-2 flex justify-between gap-2 text-sm font-medium">
        {title}
        <span className="text-xs font-normal text-muted-foreground">{t("max", { value: format(max) })}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" preserveAspectRatio="none" role="img" aria-label={title} style={{ direction: "ltr" }}>
        <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} className="stroke-border" strokeWidth={1} />
        {series.map((d, i) => {
          const h = d.v === 0 ? 0 : Math.max(3, (d.v / max) * (H - 8));
          const w = Math.max(1, bw - gap);
          const r = Math.min(4, w / 2, h);
          const x = i * bw + gap / 2;
          return (
            <g key={d.day}>
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent">
                <title>{`${shortDay(f, d.day)} — ${format(d.v)}`}</title>
              </rect>
              {h > 0 ? (
                <path
                  className="pointer-events-none fill-primary"
                  d={`M${x},${H} v${-(h - r)} q0,${-r} ${r},${-r} h${Math.max(0, w - 2 * r)} q${r},0 ${r},${r} v${h - r} z`}
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular-nums" dir="ltr">
        {ticks.map((i) => <span key={i}>{shortDay(f, series[i].day)}</span>)}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted-foreground">{t("tableView")}</summary>
        <table className="mt-2 w-full tabular-nums">
          <tbody>
            {series.filter((d) => d.v > 0).map((d) => (
              <tr key={d.day}><td>{shortDay(f, d.day)}</td><td className="text-end"><bdi>{format(d.v)}</bdi></td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Weekday × hour grid (Africa/Tunis), one hue light → dark. */
function Heatmap({ rows, title, t, f }: { rows: HeatRow[]; title: string; t: T; f: F }) {
  const { grid, max, total } = buildHeatmap(rows);
  const { start, end } = activeHours(grid);
  const hours = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  // 2024-01-01 is a Monday.
  const weekday = (d: number, style: "short" | "long") => f.dateTime(new Date(Date.UTC(2024, 0, d, 12)), { weekday: style, timeZone: "UTC" });
  const top = peak(grid);
  const opacity = ["", "opacity-25", "opacity-50", "opacity-75", "opacity-100"];
  return (
    <figure className="rounded-xl border p-3">
      <figcaption className="mb-1 text-sm font-medium">{title}</figcaption>
      <p className="mb-2 text-xs text-muted-foreground">
        {top ? t("peak", { day: weekday(top.dow, "long"), hour: `${top.hour}:00` }) : t("noData")}
        {" · "}{t("tzNote")}
      </p>
      {total > 0 ? (
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-0.5 text-[10px] tabular-nums" aria-label={title}>
            <thead>
              <tr>
                <th />
                {hours.map((h) => <th key={h} scope="col" className="w-6 min-w-6 font-normal text-muted-foreground">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {grid.map((row, d) => (
                <tr key={d}>
                  <th scope="row" className="pe-1 text-start font-normal text-muted-foreground">{weekday(d + 1, "short")}</th>
                  {hours.map((h) => {
                    const n = row[h];
                    const level = heatLevel(n, max);
                    return (
                      <td key={h} className="relative h-6 w-6 min-w-6 rounded-sm bg-muted p-0" title={`${weekday(d + 1, "long")} ${h}:00 — ${f.number(n)}`}>
                        {level > 0 ? <span aria-hidden className={cn("absolute inset-0 rounded-sm bg-primary", opacity[level])} /> : null}
                        <span className="sr-only">{f.number(n)}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground" aria-hidden>
            <span>{t("less")}</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className="relative inline-block size-3 rounded-sm bg-muted">
                {l > 0 ? <span className={cn("absolute inset-0 rounded-sm bg-primary", opacity[l])} /> : null}
              </span>
            ))}
            <span>{t("more")}</span>
          </div>
        </div>
      ) : null}
    </figure>
  );
}

function RankedList({ title, rows, value, empty }: { title: string; rows: { key: string; name: string; n: number; label: string }[]; value: string; empty: string }) {
  const top = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="rounded-xl border p-3">
      <h3 className="mb-2 flex justify-between text-sm font-medium">{title}<span className="text-xs font-normal text-muted-foreground">{value}</span></h3>
      {rows.length === 0 ? <p className="text-xs text-muted-foreground">{empty}</p> : (
        <ol className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="text-sm">
              <div className="flex justify-between gap-2"><span className="min-w-0 truncate">{r.name}</span><span className="shrink-0 tabular-nums"><bdi>{r.label}</bdi></span></div>
              <div className="mt-0.5 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(r.n / top) * 100}%` }} /></div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* Sections ------------------------------------------------------------------- */

export async function ScansSection({ scans, range }: { scans: RestaurantScanStats; range: StatsRange }) {
  const t = await getTranslations("restaurantStats");
  const f = await getFormatter();
  const total = compare(scans.total, scans.previous);
  return (
    <section aria-labelledby="stats-scans" className="space-y-3">
      <h2 id="stats-scans" className="text-lg font-semibold">{t("scansTitle")}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label={t("scans")} value={f.number(scans.total)} delta={<Delta c={total} t={t} f={f} />} />
        <Tile label={t("scansPerDay")} value={f.number(Math.round((scans.total / range.days) * 10) / 10)} />
        <Tile label={t("links")} value={f.number(scans.links.length)} />
      </div>
      {scans.links.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noLinks")}</p>
      ) : (
        <>
          <DailyBars title={t("scansDaily")} series={scans.daily.map((d) => ({ day: d.day, v: d.n }))} format={(n) => f.number(n)} t={t} f={f} />
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("perLink")}</caption>
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="p-2 text-start font-medium">{t("link")}</th>
                  <th scope="col" className="p-2 text-end font-medium">{t("scans")}</th>
                  <th scope="col" className="p-2 text-end font-medium">{t("previousShort")}</th>
                  <th scope="col" className="p-2 text-end font-medium">{t("change")}</th>
                </tr>
              </thead>
              <tbody>
                {scans.links.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="p-2">
                      <div className="font-medium">{l.label || l.code}</div>
                      <div className="text-xs text-muted-foreground"><bdi>/r/{l.code}</bdi>{l.active ? "" : ` · ${t("inactive")}`}</div>
                    </td>
                    <td className="p-2 text-end tabular-nums">{f.number(l.current)}</td>
                    <td className="p-2 text-end tabular-nums text-muted-foreground">{f.number(l.previous)}</td>
                    <td className="p-2 text-end"><Delta c={compare(l.current, l.previous)} t={t} f={f} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export async function ScanHeatmapSection({ scans }: { scans: RestaurantScanStats }) {
  const t = await getTranslations("restaurantStats");
  const f = await getFormatter();
  return <Heatmap rows={scans.heat} title={t("heatScans")} t={t} f={f} />;
}

export async function OrdersSection({ orders }: { orders: RestaurantOrderStats }) {
  const t = await getTranslations("restaurantStats");
  const f = await getFormatter();
  const { current: cur, previous: prev } = orders;
  const avgCur = averageMillimes(cur.revenueMillimes, cur.revenueOrders);
  const avgPrev = averageMillimes(prev.revenueMillimes, prev.revenueOrders);
  const lostCur = rate(cur.rejected + cur.cancelled, cur.orders);
  const lostPrev = rate(prev.rejected + prev.cancelled, prev.orders);
  const dineShare = rate(cur.dineInMillimes, cur.revenueMillimes);
  const duration = (s: number | null) => {
    if (s == null) return "—";
    const { min, sec } = splitDuration(s);
    return min > 0 ? t("durationMin", { min, sec }) : t("durationSec", { sec });
  };
  const durationDelta = (a: number | null, b: number | null) =>
    a != null && b != null ? <Delta c={compare(Math.round(a), Math.round(b))} t={t} f={f} goodWhenUp={false} /> : undefined;
  return (
    <>
      <section aria-labelledby="stats-orders" className="space-y-3">
        <h2 id="stats-orders" className="text-lg font-semibold">{t("ordersTitle")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label={t("revenue")} value={money(cur.revenueMillimes)} delta={<Delta c={compare(cur.revenueMillimes, prev.revenueMillimes)} t={t} f={f} />} />
          <Tile label={t("orders")} value={f.number(cur.revenueOrders)} delta={<Delta c={compare(cur.revenueOrders, prev.revenueOrders)} t={t} f={f} />} hint={t("ordersPlaced", { count: cur.orders })} />
          <Tile label={t("avgTicket")} value={money(avgCur)} delta={<Delta c={compare(avgCur, avgPrev)} t={t} f={f} />} />
          <Tile
            label={t("lostRate")}
            value={lostCur == null ? "—" : `${f.number(lostCur)} %`}
            delta={lostCur != null && lostPrev != null ? <Delta c={compare(lostCur, lostPrev)} t={t} f={f} goodWhenUp={false} /> : undefined}
            hint={t("lostDetail", { rejected: cur.rejected, cancelled: cur.cancelled })}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t("revenueDefinition")}</p>
        <DailyBars title={t("revenueDaily")} series={orders.daily.map((d) => ({ day: d.day, v: d.millimes }))} format={(n) => money(n)} t={t} f={f} />
        <div className="rounded-xl border p-3">
          <h3 className="mb-2 text-sm font-medium">{t("splitTitle")}</h3>
          {cur.revenueOrders === 0 ? <p className="text-xs text-muted-foreground">{t("noData")}</p> : (
            <>
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={t("splitAria", { dineIn: dineShare ?? 0 })}>
                {cur.dineInMillimes > 0 ? <div className="h-full bg-chart-1" style={{ flexGrow: cur.dineInMillimes }} /> : null}
                {cur.takeawayMillimes > 0 ? <div className="h-full bg-chart-2" style={{ flexGrow: cur.takeawayMillimes }} /> : null}
              </div>
              <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                <li className="flex items-center gap-2">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-sm bg-chart-1" />
                  <span>{t("dineIn")}</span>
                  <span className="ms-auto tabular-nums"><bdi>{money(cur.dineInMillimes)}</bdi> · {t("ordersCount", { count: cur.dineInOrders })}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-sm bg-chart-2" />
                  <span>{t("takeaway")}</span>
                  <span className="ms-auto tabular-nums"><bdi>{money(cur.takeawayMillimes)}</bdi> · {t("ordersCount", { count: cur.takeawayOrders })}</span>
                </li>
              </ul>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="stats-items" className="space-y-3">
        <h2 id="stats-items" className="text-lg font-semibold">{t("itemsTitle")}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <RankedList
            title={t("topQuantity")} value={t("quantity")} empty={t("noData")}
            rows={orders.topByQuantity.map((r) => ({ key: r.key, name: r.name, n: r.quantity, label: f.number(r.quantity) }))}
          />
          <RankedList
            title={t("topRevenue")} value={t("revenue")} empty={t("noData")}
            rows={orders.topByRevenue.map((r) => ({ key: r.key, name: r.name, n: r.millimes, label: money(r.millimes) }))}
          />
        </div>
      </section>

      <section aria-labelledby="stats-service" className="space-y-3">
        <h2 id="stats-service" className="text-lg font-semibold">{t("serviceTitle")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label={t("medianAccept")} value={duration(cur.medianAcceptSeconds)} delta={durationDelta(cur.medianAcceptSeconds, prev.medianAcceptSeconds)} />
          <Tile label={t("medianReady")} value={duration(cur.medianReadySeconds)} delta={durationDelta(cur.medianReadySeconds, prev.medianReadySeconds)} />
          <Tile label={t("waiterCalls")} value={f.number(orders.service.current.waiter)} delta={<Delta c={compare(orders.service.current.waiter, orders.service.previous.waiter)} t={t} f={f} />} />
          <Tile label={t("billRequests")} value={f.number(orders.service.current.bill)} delta={<Delta c={compare(orders.service.current.bill, orders.service.previous.bill)} t={t} f={f} />} />
        </div>
        <p className="text-xs text-muted-foreground">{t("serviceDefinition")}</p>
      </section>

      <Heatmap rows={orders.heat} title={t("heatOrders")} t={t} f={f} />
    </>
  );
}
