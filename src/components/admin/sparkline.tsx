/** Tiny server-rendered trend line with an accessible summary and per-point tooltips. */
export function Sparkline({ points, label, format }: { points: { day: string; total: number }[]; label: string; format: (n: number) => string }) {
  const W = 240, H = 48, P = 3;
  const max = Math.max(1, ...points.map((p) => p.total));
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join(" ");
  const total = points.reduce((s, p) => s + p.total, 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-12 w-full" role="img" aria-label={`${label}: ${format(total)}`} style={{ direction: "ltr" }}>
      <path d={d} fill="none" className="stroke-primary" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) =>
        p.total > 0 ? (
          <circle key={p.day} cx={x(i)} cy={y(p.total)} r={2.5} className="fill-primary stroke-background" strokeWidth={1.5}>
            <title>{`${p.day}: ${format(p.total)}`}</title>
          </circle>
        ) : null,
      )}
    </svg>
  );
}
