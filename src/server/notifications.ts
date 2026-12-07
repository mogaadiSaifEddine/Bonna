import "server-only";
import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { notificationLog, orders, type OrderStatus } from "@/db/schema";
import { dirFor } from "@/i18n/routing";
import { loose } from "@/lib/i18n-dynamic";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { appUrl, env } from "@/lib/env";
import { formatTND } from "@/lib/money";
import { trackingPath } from "@/lib/order-access";
import { waLink } from "@/lib/whatsapp";

export type OrderEvent = OrderStatus | "order_placed" | "receipt_submitted" | "comment_added";

/** Events the client is emailed about. */
const CLIENT_EVENTS = new Set<OrderEvent>([
  "order_placed", "in_design", "proof_sent", "approved", "deposit_pending", "deposit_paid",
  "printing", "shipped", "delivered", "completed", "cancelled",
]);
/** Events the admin inbox (ADMIN_EMAIL) is told about. */
const ADMIN_EVENTS = new Set<OrderEvent>(["order_placed", "changes_requested", "approved", "receipt_submitted", "comment_added"]);

type Order = typeof orders.$inferSelect;

function localePath(locale: string, path: string) {
  return locale === "fr" ? path : `/${locale}${path}`;
}

export function orderTrackingUrl(order: Pick<Order, "id" | "locale">) {
  return `${appUrl()}${localePath(order.locale, trackingPath(order.id))}`;
}

async function messageFor(order: Order, event: OrderEvent, locale = order.locale) {
  const t = loose(await getTranslations({ locale: locale as "fr", namespace: "notify" }));
  const params = {
    number: order.number,
    name: order.contactName.split(" ")[0] ?? order.contactName,
    deposit: formatTND(order.depositMillimes),
    total: formatTND(order.totalMillimes),
    url: orderTrackingUrl(order),
  };
  const key = event in { order_placed: 1, receipt_submitted: 1, comment_added: 1 } ? event : `status.${event}`;
  return {
    subject: t(`${key}.subject`, params),
    body: t(`${key}.body`, params),
    cta: t("cta"),
    url: params.url,
  };
}

/** Prefilled WhatsApp message (admin → client) for an order event. */
export async function whatsAppLinkFor(order: Order, event: OrderEvent) {
  const m = await messageFor(order, event);
  return waLink(`${m.body}\n${m.url}`, order.contactPhone);
}

/** Sends the emails for an event and logs them. Returns the WhatsApp link for the admin UI. */
export async function notifyOrderEvent(orderId: string, event: OrderEvent) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return null;

  if (CLIENT_EVENTS.has(event)) {
    const m = await messageFor(order, event);
    const res = await sendEmail({
      to: order.contactEmail,
      subject: m.subject,
      text: `${m.body}\n\n${m.url}`,
      html: emailLayout({
        title: m.subject,
        body: `<p>${escapeHtml(m.body).replace(/\n/g, "<br>")}</p>`,
        cta: { label: m.cta, url: m.url },
        dir: dirFor(order.locale),
      }),
    });
    await db.insert(notificationLog).values({
      orderId, channel: "email", recipient: order.contactEmail, template: event, status: res.ok ? "sent" : "failed", error: res.error,
    });
  }

  const adminEmail = env().ADMIN_EMAIL;
  if (adminEmail && ADMIN_EVENTS.has(event)) {
    const m = await messageFor(order, event, "fr");
    const adminUrl = `${appUrl()}/admin/commandes/${order.id}`;
    const res = await sendEmail({
      to: adminEmail,
      subject: `[Admin] ${m.subject}`,
      text: `${order.number} — ${order.contactName} (${order.contactPhone})\n${adminUrl}`,
      html: emailLayout({
        title: `${order.number} · ${m.subject}`,
        body: `<p>${escapeHtml(order.contactName)} · ${escapeHtml(order.contactPhone)} · ${formatTND(order.totalMillimes)}</p>`,
        cta: { label: "Ouvrir la commande", url: adminUrl },
      }),
    });
    await db.insert(notificationLog).values({
      orderId, channel: "email", recipient: adminEmail, template: `admin:${event}`, status: res.ok ? "sent" : "failed", error: res.error,
    });
  }

  return { whatsappUrl: await whatsAppLinkFor(order, event) };
}
