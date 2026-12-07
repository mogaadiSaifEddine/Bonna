import { getFormatter, getTranslations } from "next-intl/server";
import type { ScanStats } from "@/server/links";

/** Headline tiles + 30-day daily bars + ranked breakdowns. Single series → one hue, no legend. */
export async function ScanStatsView({ stats }: { stats: ScanStats }) {
  const t = await getTranslations("links");
  const f = await getFormatter();
  const max = Math.max(1, ...stats.daily.map((d) => d.n));
  const W = 600, H = 140, gap = 2, bw = W / stats.daily.length;
  const tiles = [
    { label: t("stats.period"), value: stats.period },
    { label: t("stats.total"), value: stats.total },
    { label: t("stats.perDay"), value: Math.round((stats.period / stats.daily.length) * 10) / 10 },
  ];
  const breakdowns = [
    { title: t("stats.devices"), rows: stats.devices.map((d) => ({ ...d, key: ["mobile", "tablet", "desktop"].includes(d.key) ? t(`devices.${d.key as "mobile"}`) : d.key })) },
    { title: t("stats.os"), rows: stats.os },
    { title: t("stats.countries"), rows: stats.countries.map((c) => ({ ...c, key: c.key === "?" ? t("stats.unknown") : c.key })) },
  ];
  return (
    <section className="space-y-4" aria-labelledby="scan-stats">
      <h2 id="scan-stats" className="text-lg font-semibold">{t("stats.title")}</h2>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border p-3">
            <div className="text-2xl font-semibold tabular-nums">{f.number(x.value)}</div>
            <div className="text-xs text-muted-foreground">{x.label}</div>
          </div>
        ))}
      </div>
      <figure className="rounded-xl border p-3">
        <figcaption className="mb-2 flex justify-between text-sm font-medium">
          {t("stats.daily")}
          <span className="text-xs font-normal text-muted-foreground">max {f.number(max)}</span>
        </figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("stats.daily")} style={{ direction: "ltr" }}>
          <line x1={0} x2={W} y1={H} y2={H} className="stroke-border" strokeWidth={1} />
          {stats.daily.map((d, i) => {
            const h = d.n === 0 ? 0 : Math.max(3, (d.n / max) * (H - 8));
            const x = i * bw + gap / 2;
            return (
              <g key={d.day}>
                {/* hit target larger than the mark, with a native tooltip */}
                <rect x={i * bw} y={0} width={bw} height={H} fill="transparent">
                  <title>{`${f.dateTime(new Date(`${d.day}T12:00:00`), { day: "numeric", month: "short" })} — ${d.n}`}</title>
                </rect>
                {h > 0 ? (
                  <path
                    className="pointer-events-none fill-primary"
                    d={`M${x},${H} v${-(h - 4)} q0,-4 4,-4 h${Math.max(0, bw - gap - 8)} q4,0 4,4 v${h - 4} z`}
                  />
                ) : null}
              </g>
            );
          })}
        </svg>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular-nums" dir="ltr">
          {[0, Math.floor(stats.daily.length / 2), stats.daily.length - 1].map((i) => (
            <span key={i}>{f.dateTime(new Date(`${stats.daily[i].day}T12:00:00`), { day: "numeric", month: "short" })}</span>
          ))}
        </div>
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground">{t("stats.table")}</summary>
          <table className="mt-2 w-full tabular-nums">
            <tbody>
              {stats.daily.filter((d) => d.n > 0).map((d) => (
                <tr key={d.day}><td>{d.day}</td><td className="text-end">{d.n}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </figure>
      <div className="grid gap-3 sm:grid-cols-3">
        {breakdowns.map((b) => {
          const top = Math.max(1, ...b.rows.map((r) => r.n));
          return (
            <div key={b.title} className="rounded-xl border p-3">
              <h3 className="mb-2 text-sm font-medium">{b.title}</h3>
              {b.rows.length === 0 ? <p className="text-xs text-muted-foreground">—</p> : (
                <ul className="space-y-1.5">
                  {b.rows.map((r) => (
                    <li key={r.key} className="text-xs">
                      <div className="flex justify-between"><span>{r.key}</span><span className="tabular-nums">{r.n}</span></div>
                      <div className="mt-0.5 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(r.n / top) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t("stats.privacy")}</p>
    </section>
  );
}
