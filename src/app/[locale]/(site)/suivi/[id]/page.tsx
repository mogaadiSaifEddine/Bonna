import { asc, desc, eq, inArray } from "drizzle-orm";
import { CheckCircle2, FileText, Pencil, Upload, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { ProgressStepper } from "@/components/orders/progress-stepper";
import { StatusBadge } from "@/components/orders/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { orderItems, orderStatusHistory, payments, proofs } from "@/db/schema";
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
  const itemIds = items.map((i) => i.id);
  const proofRows = itemIds.length
    ? await db.select({ id: proofs.id, itemId: proofs.orderItemId, version: proofs.version }).from(proofs).where(inArray(proofs.orderItemId, itemIds)).orderBy(desc(proofs.version))
    : [];
  const latestProof = new Map<string, { id: string; version: number }>();
  for (const p of proofRows) if (!latestProof.has(p.itemId)) latestProof.set(p.itemId, p);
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
        <div className="flex items-center gap-2">
          <StatusBadge status={order.status} />
          <Button asChild size="sm" variant="ghost">
            <Link href={`/suivi/${order.id}/facture${q}`}>
              <FileText className="size-4" aria-hidden />
              {t("design.invoice")}
            </Link>
          </Button>
        </div>
      </div>

      <section className="rounded-xl border p-4">
        <ProgressStepper status={order.status} />
      </section>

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
              {it.designStatus !== "not_required" && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge variant={it.designStatus === "proof_sent" ? "default" : "secondary"}>
                    {it.designMode === "own_file" && it.designStatus === "awaiting_brief"
                      ? t("design.awaitingFile")
                      : it.designMode === "own_file" && it.designStatus === "in_design"
                        ? t("design.fileUnderReview")
                        : t(`design.itemStatus.${it.designStatus}`)}
                  </Badge>
                  {order.status !== "cancelled" && it.designStatus !== "approved" && it.designMode === "we_design" && (
                    <Button asChild size="sm" variant={it.designStatus === "awaiting_brief" ? "default" : "outline"}>
                      <Link href={`/suivi/${order.id}/brief/${it.id}${q}`}>
                        <Pencil className="size-3.5" aria-hidden />
                        {t("tracking.completeBrief")}
                      </Link>
                    </Button>
                  )}
                  {order.status !== "cancelled" && it.designStatus !== "approved" && it.designMode === "own_file" && (
                    <Button asChild size="sm" variant={it.designStatus === "awaiting_brief" ? "default" : "outline"}>
                      <Link href={`/suivi/${order.id}/brief/${it.id}${q}`}>
                        <Upload className="size-3.5" aria-hidden />
                        {t("tracking.uploadFile")}
                      </Link>
                    </Button>
                  )}
                  {latestProof.get(it.id) && (
                    <Button asChild size="sm" variant={it.designStatus === "proof_sent" ? "default" : "outline"}>
                      <Link href={`/suivi/${order.id}/epreuve/${latestProof.get(it.id)!.id}${q}`}>
                        <Eye className="size-3.5" aria-hidden />
                        {t("design.viewProof")} · v{latestProof.get(it.id)!.version}
                      </Link>
                    </Button>
                  )}
                </div>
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
