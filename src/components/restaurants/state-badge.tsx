import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { SubscriptionState } from "@/lib/subscription";

const VARIANT: Record<SubscriptionState, string> = {
  active: "bg-emerald-100 text-emerald-900",
  expiring: "bg-amber-100 text-amber-900",
  grace: "bg-orange-100 text-orange-900",
  expired: "bg-red-100 text-red-900",
  cancelled: "bg-stone-200 text-stone-800",
};

export function SubscriptionStateBadge({ state }: { state: SubscriptionState }) {
  const t = useTranslations("subscriptions.states");
  return <Badge variant="outline" className={`border-0 ${VARIANT[state]}`}>{t(state)}</Badge>;
}
