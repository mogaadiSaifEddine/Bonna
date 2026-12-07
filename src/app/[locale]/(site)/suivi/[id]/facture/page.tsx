import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { deliveryZones, orderItems, payments } from "@/db/schema";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { getOrderAccess } from "@/server/orders";
import { PrintButton } from "./print-button";

export const metadata = { robots: { index: false, follow: false } };

export default async function InvoicePage({ params, searchParams }: PageProps<"/[locale]/suivi/[id]/facture">) {
  const { locale, id } = await params;
  const sp = await searchParams;
  setRequestLocale(locale as "fr");
  const access = await getOrderAccess(id, typeof sp.t === "string" ? sp.t : null);
  if (!access) notFound();
  const { order } = access;
  const t = await getTranslations();
  const f = await getFormatter();
  const [items, pays, [zone]] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.position)),
    db.select().from(payments).where(eq(payments.orderId, id)),
    db.select().from(deliveryZones).where(eq(deliveryZones.code, order.governorate)).limit(1),
  ]);
  const paid = pays.filter((p) => p.status === "confirmed" && p.type !== "subscription").reduce((s, p) => s + p.amountMillimes, 0);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 print:max-w-none print:p-0">
      <div className="mb-6 flex justify-end print:hidden">
        <PrintButton label={t("design.print")} />
      </div>
      <article className="rounded-xl border p-6 print:border-0">
        <header className="flex flex-wrap justify-between gap-4 border-b pb-4">
          <div>
            <div className="text-xl font-bold text-primary">{t("common.brand")}</div>
            <div className="text-sm text-muted-foreground">{t("design.seller")}</div>
          </div>
          <div className="text-end">
            <h1 className="text-lg font-semibold">{t("design.invoiceTitle", { number: order.number })}</h1>
            <div className="text-sm text-muted-foreground">{f.dateTime(order.createdAt, { dateStyle: "long" })}</div>
          </div>
        </header>
        <section className="mt-4 text-sm">
          <div className="font-medium">{order.contactName}</div>
          <div>{order.contactPhone} · {order.contactEmail}</div>
          <div>{[order.address, order.city, zone ? lt(zone.name, locale) : order.governorate].filter(Boolean).join(", ")}</div>
        </section>
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b text-start text-muted-foreground">
              <th className="py-2 text-start font-medium">{t("tracking.items")}</th>
              <th className="py-2 text-end font-medium">{t("catalogue.quantity")}</th>
              <th className="py-2 text-end font-medium">{t("catalogue.total")}</th>
            </tr>
          </thead>
          <tbody>
            {items.filter((i) => !i.parentItemId).map((i) => (
              <tr key={i.id} className="border-b">
                <td className="py-2">
                  {lt(i.name, locale)}
                  {i.options.length > 0 && <div className="text-xs text-muted-foreground">{i.options.map((o) => lt(o.label, locale)).join(" · ")}</div>}
                </td>
                <td className="py-2 text-end tabular-nums">{i.quantity}</td>
                <td className="py-2 text-end tabular-nums">{money(i.lineTotalMillimes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="ms-auto mt-4 w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><dt>{t("cart.subtotal")}</dt><dd className="tabular-nums">{money(order.subtotalMillimes)}</dd></div>
          <div className="flex justify-between"><dt>{t("cart.delivery")}</dt><dd className="tabular-nums">{money(order.deliveryFeeMillimes)}</dd></div>
          {order.extraFeesMillimes > 0 && <div className="flex justify-between"><dt>+</dt><dd className="tabular-nums">{money(order.extraFeesMillimes)}</dd></div>}
          <div className="flex justify-between border-t pt-1 font-semibold"><dt>{t("cart.total")}</dt><dd className="tabular-nums">{money(order.totalMillimes)}</dd></div>
          <div className="flex justify-between"><dt>{t("design.paid")}</dt><dd className="tabular-nums">{money(paid)}</dd></div>
          <div className="flex justify-between font-semibold"><dt>{t("design.due")}</dt><dd className="tabular-nums">{money(Math.max(0, order.totalMillimes - paid))}</dd></div>
        </dl>
      </article>
    </div>
  );
}
