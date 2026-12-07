import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/db/schema";
import { cn } from "@/lib/utils";

const TONE: Record<OrderStatus, string> = {
  brief_received: "bg-slate-100 text-slate-800",
  in_design: "bg-indigo-100 text-indigo-800",
  proof_sent: "bg-sky-100 text-sky-800",
  changes_requested: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-800",
  deposit_pending: "bg-orange-100 text-orange-900",
  deposit_paid: "bg-teal-100 text-teal-800",
  printing: "bg-violet-100 text-violet-800",
  shipped: "bg-blue-100 text-blue-800",
  delivered: "bg-green-100 text-green-800",
  completed: "bg-green-200 text-green-900",
  cancelled: "bg-red-100 text-red-800",
};

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const t = useTranslations("status");
  return <Badge className={cn("border-0 font-medium", TONE[status], className)}>{t(status)}</Badge>;
}
