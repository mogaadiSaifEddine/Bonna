import { asc, desc, eq } from "drizzle-orm";
import { CheckCircle2 } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { StatusBadge } from "@/components/orders/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { orderItems, orderStatusHistory, payments } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { getOrderAccess } from "@/server/orders";

export const metadata = { robots: { index: false, follow: false } };

export default async function TrackingPage({ params, searchParams }: PageProps<"/[locale]/suivi/[id]">) {
  const { locale, id } = await params;
  const sp = await searchParams;
  setRequestLocale(locale as "fr");
  const token = typeof sp.t === "string" ? sp.t : null;
  const access = await getOrderAccess(id, token);
  if (!access) notFound();
  const { order } = access;
  const t = await getTranslations();
  const f = await getFormatter();
  const q = token ? `?t=${token}` : "";

  const [items, history, pays] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.position)),
    db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, order.id)).orderBy(asc(orderStatusHistory.createdAt)),
    db.select().from(payments).where(eq(payments.orderId, order.id)).orderBy(desc(payments.createdAt)),
  ]);
  const deposit = pays.find((p) => p.type === "deposit");
  const depositOpen = deposit && ["pending", "rejected"].includes(deposit.status) && order.status !== "cancelled";

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      {sp.new === "1" && (
        <Alert className="border-emerald-200 bg-emerald-50">
          <CheckCircle2 className="size-4 text-emerald-700" />
          <AlertTitle>{t("tracking.thanks")}</AlertTitle>
          <AlertDescription>{t("tracking.thanksText")}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("tracking.title", { number: order.number })}</h1>
          <p className="text-sm text-muted-foreground">{t("tracking.placedOn", { date: f.dateTime(order.createdAt, { dateStyle: "long" }) })}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <section className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">{t("tracking.items")}</h2>
        <ul className="divide-y">
          {items.map((it) => (
            <li key={it.id} className={it.parentItemId ? "py-2 ps-4 text-sm" : "py-3"}>
              <div className="flex justify-between gap-3">
                <span>
                  <span className="tabular-nums">{it.quantity} ×</span> {lt(it.name, locale)}
                </span>
                {!it.parentItemId && <span className="tabular-nums">{money(it.lineTotalMillimes)}</span>}
              </div>
              {it.options.length > 0 && (
                <div className="text-xs text-muted-foreground">{it.options.map((o) => lt(o.label, locale)).join(" · ")}</div>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><span>{t("cart.delivery")}</span><span className="tabular-nums">{money(order.deliveryFeeMillimes)}</span></div>
          {order.extraFeesMillimes > 0 && (
            <div className="flex justify-between"><span>+</span><span className="tabular-nums">{money(order.extraFeesMillimes)}</span></div>
          )}
          <div className="flex justify-between font-semibold"><span>{t("cart.total")}</span><span className="tabular-nums">{money(order.totalMillimes)}</span></div>
          {order.depositMillimes > 0 && (
            <div className="flex justify-between text-primary">
              <span>{t("cart.deposit", { percent: order.depositPercent })}</span>
              <span className="tabular-nums">{money(order.depositMillimes)}</span>
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{t("tracking.deliveryTo", { address: [order.address, order.city].filter(Boolean).join(", ") })}</p>
      </section>

      {depositOpen && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <span className="font-medium">{t("tracking.depositDue", { amount: money(deposit.amountMillimes) })}</span>
          <Button asChild>
            <Link href={`/suivi/${order.id}/paiement${q}`}>{t("tracking.payDeposit")}</Link>
          </Button>
        </section>
      )}
      {deposit?.status === "submitted" && (
        <Alert><AlertDescription>{t("payment.submitted")}</AlertDescription></Alert>
      )}

      <section className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">{t("tracking.timeline")}</h2>
        <OrderTimeline history={history} />
      </section>
    </div>
  );
}
