import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { OrderStatus } from "@/db/schema";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "brief", statuses: ["brief_received"] },
  { key: "design", statuses: ["in_design", "proof_sent", "changes_requested"] },
  { key: "approval", statuses: ["approved", "deposit_pending"] },
  { key: "payment", statuses: ["deposit_paid"] },
  { key: "printing", statuses: ["printing"] },
  { key: "shipping", statuses: ["shipped"] },
  { key: "done", statuses: ["delivered", "completed"] },
] as const;

/** Visual progress of an order through the production pipeline. */
export async function ProgressStepper({ status }: { status: OrderStatus }) {
  const t = await getTranslations("tracking.steps");
  if (status === "cancelled") return null;
  const current = STEPS.findIndex((s) => (s.statuses as readonly string[]).includes(status));
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label={t("label")}>
      {STEPS.map((s, i) => {
        const done = i < current || status === "completed";
        const active = i === current && status !== "completed";
        return (
          <li key={s.key} className="flex flex-col items-center gap-1 text-center" aria-current={active ? "step" : undefined}>
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full border text-xs font-semibold",
                done && "border-primary bg-primary text-primary-foreground",
                active && "border-primary text-primary ring-4 ring-primary/20",
                !done && !active && "text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span className={cn("text-[11px] leading-tight", active ? "font-semibold" : "text-muted-foreground")}>{t(s.key)}</span>
          </li>
        );
      })}
    </ol>
  );
}
