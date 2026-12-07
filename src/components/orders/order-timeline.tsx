import { getFormatter, getTranslations } from "next-intl/server";
import type { OrderStatus } from "@/db/schema";

export async function OrderTimeline({ history }: { history: { toStatus: OrderStatus; createdAt: Date; note: string | null }[] }) {
  const t = await getTranslations("status");
  const f = await getFormatter();
  return (
    <ol className="relative space-y-4 border-s ps-5">
      {history.map((h, i) => (
        <li key={i} className="relative">
          <span className="absolute -start-[25px] top-1.5 size-2.5 rounded-full bg-primary" aria-hidden />
          <div className="text-sm font-medium">{t(h.toStatus)}</div>
          <time className="text-xs text-muted-foreground" dateTime={h.createdAt.toISOString()}>
            {f.dateTime(h.createdAt, { dateStyle: "medium", timeStyle: "short" })}
          </time>
          {h.note && <p className="mt-1 text-sm text-muted-foreground">{h.note}</p>}
        </li>
      ))}
    </ol>
  );
}
