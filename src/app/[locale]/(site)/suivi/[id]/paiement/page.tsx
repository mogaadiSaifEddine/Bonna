import { and, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CopyButton } from "@/components/ui/copy-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { money } from "@/lib/money";
import { getOrderAccess } from "@/server/orders";
import { getSettings } from "@/server/settings";
import { ReceiptForm } from "./receipt-form";

export const metadata = { robots: { index: false, follow: false } };

export default async function PaymentPage({ params, searchParams }: PageProps<"/[locale]/suivi/[id]/paiement">) {
  const { locale, id } = await params;
  const sp = await searchParams;
  setRequestLocale(locale as "fr");
  const token = typeof sp.t === "string" ? sp.t : null;
  const access = await getOrderAccess(id, token);
  if (!access) notFound();
  const { order } = access;
  const t = await getTranslations();
  const settings = await getSettings();
  const [deposit] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.orderId, order.id), eq(payments.type, "deposit")))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  return (
    <div className="mx-auto max-w-xl space-y-6 px-4 py-8">
      <Link href={`/suivi/${order.id}${token ? `?t=${token}` : ""}`} className="text-sm text-muted-foreground hover:underline">
        ← {t("tracking.title", { number: order.number })}
      </Link>
      <h1 className="text-2xl font-bold">{t("payment.title")}</h1>
      {!deposit || order.status === "cancelled" ? (
        <p className="text-muted-foreground">{t("payment.notDue")}</p>
      ) : (
        <>
          <div className="rounded-xl border p-4">
            <div className="text-sm text-muted-foreground">{t("payment.amount")}</div>
            <div className="text-3xl font-bold tabular-nums">{money(deposit.amountMillimes)}</div>
            <div className="mt-1 flex items-center gap-2 text-sm">{order.number} <CopyButton value={order.number} /></div>
          </div>
          {deposit.method === "d17" ? (
            <div className="rounded-xl border p-4 text-sm">
              <p>{t("payment.d17Details")}</p>
              <div className="mt-2 flex items-center justify-between gap-2"><p className="text-xl font-semibold tabular-nums" dir="ltr">{settings.d17_phone}</p><CopyButton value={settings.d17_phone} /></div>
            </div>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border p-4 text-sm">
              <dt className="col-span-2 font-semibold">{t("payment.bankDetails")}</dt>
              <dt className="text-muted-foreground">{t("payment.bank")}</dt><dd>{settings.bank_transfer.bankName}</dd>
              <dt className="text-muted-foreground">{t("payment.holder")}</dt><dd>{settings.bank_transfer.holder}</dd>
              <dt className="text-muted-foreground">{t("payment.rib")}</dt><dd className="flex items-center justify-between gap-2"><span className="font-mono" dir="ltr">{settings.bank_transfer.rib}</span><CopyButton value={settings.bank_transfer.rib} /></dd>
            </dl>
          )}
          {deposit.status === "confirmed" && <Alert><AlertDescription>{t("payment.confirmed")}</AlertDescription></Alert>}
          {deposit.status === "submitted" && <Alert><AlertDescription>{t("payment.submitted")}</AlertDescription></Alert>}
          {deposit.status === "rejected" && (
            <Alert variant="destructive"><AlertDescription>{t("payment.rejected", { note: deposit.note ?? "" })}</AlertDescription></Alert>
          )}
          {deposit.status !== "confirmed" && <ReceiptForm orderId={order.id} token={token} />}
        </>
      )}
    </div>
  );
}
