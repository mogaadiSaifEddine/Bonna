import "server-only";
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { after } from "next/server";
import { db } from "@/db";
import { clients, menuOrders, notificationLog, restaurantTables, restaurants, users } from "@/db/schema";
import { dirFor } from "@/i18n/routing";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { formatTND } from "@/lib/money";
import { escalationTemplate, escalationWindowStart, selectEscalations } from "@/lib/order-alerts";
import { reportError } from "@/lib/report-error";
import { pushToRestaurant } from "@/server/push";

const uiLocale = (l: string) => (l === "ar" || l === "en" ? l : "fr");
const tr = (locale: string) => getTranslations({ locale: uiLocale(locale), namespace: "orderAlerts" });

/**
 * Runs a notification after the response is sent (the diner never waits for it).
 * Errors are reported, never thrown.
 */
export function notifyAfterResponse(source: string, fn: () => Promise<unknown>) {
  const run = async () => {
    try {
      await fn();
    } catch (e) {
      await reportError(source, e);
    }
  };
  try {
    after(run);
  } catch {
    // Outside a request scope (scripts, tests): run now without awaiting.
    void run();
  }
}

/** Push: a new order was placed. */
export function pushNewOrder(restaurantId: string, o: { seq: number; kind: "dine_in" | "takeaway"; tableLabel: string | null; itemCount: number; totalMillimes: number }) {
  return pushToRestaurant(restaurantId, async (locale) => {
    const t = await tr(locale);
    const params = { seq: o.seq, table: o.tableLabel ?? "?", count: o.itemCount, total: formatTND(o.totalMillimes) };
    return {
      title: t("push.newOrderTitle", params),
      body: o.kind === "dine_in" ? t("push.newOrderBodyTable", params) : t("push.newOrderBodyTakeaway", params),
      tag: `${restaurantId}:order-${o.seq}`,
      renotify: true,
    };
  });
}

/** Push: a table called a waiter or asked for the bill. */
export function pushServiceRequest(restaurantId: string, r: { kind: "waiter" | "bill"; tableLabel: string }) {
  return pushToRestaurant(restaurantId, async (locale) => {
    const t = await tr(locale);
    return {
      title: r.kind === "waiter" ? t("push.waiterTitle", { table: r.tableLabel }) : t("push.billTitle", { table: r.tableLabel }),
      body: t("push.serviceBody"),
      tag: `${restaurantId}:service-${r.kind}-${r.tableLabel}`,
      renotify: true,
    };
  });
}

function boardUrl(locale: string, restaurantId: string) {
  const l = uiLocale(locale);
  return `${appUrl()}${l === "fr" ? "" : `/${l}`}/compte/restaurants/${restaurantId}/commandes`;
}

/**
 * Cron job: emails (and pushes again) the owner about orders still `pending` after the restaurant's
 * `ordering.alertAfterMinutes`. Once per order, deduped through notification_log.
 */
export async function runOrderEscalations(now = new Date()) {
  const rows = await db
    .select({
      id: menuOrders.id,
      seq: menuOrders.seq,
      status: menuOrders.status,
      kind: menuOrders.kind,
      createdAt: menuOrders.createdAt,
      totalMillimes: menuOrders.totalMillimes,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      ordering: restaurants.ordering,
      tableLabel: restaurantTables.label,
      ownerEmail: users.email,
      ownerLocale: users.locale,
    })
    .from(menuOrders)
    .innerJoin(restaurants, eq(restaurants.id, menuOrders.restaurantId))
    .innerJoin(clients, eq(clients.id, restaurants.clientId))
    .innerJoin(users, eq(users.id, clients.userId))
    .leftJoin(restaurantTables, eq(restaurantTables.id, menuOrders.tableId))
    .where(
      and(
        eq(menuOrders.status, "pending"),
        gte(menuOrders.createdAt, escalationWindowStart(now)),
        lte(menuOrders.createdAt, new Date(now.getTime() - 60_000)),
        isNull(restaurants.deletedAt),
      ),
    )
    .limit(500);
  if (rows.length === 0) return { checked: 0, sent: 0, failed: 0 };

  const log = await db
    .select({ template: notificationLog.template, status: notificationLog.status })
    .from(notificationLog)
    .where(inArray(notificationLog.template, rows.map((r) => escalationTemplate(r.id))));

  const due = selectEscalations(
    rows.map((r) => ({ ...r, alertAfterMinutes: r.ordering?.alertAfterMinutes })),
    log,
    now,
  );

  let sent = 0;
  let failed = 0;
  for (const o of due) {
    const minutes = Math.max(1, Math.floor((now.getTime() - o.createdAt.getTime()) / 60_000));
    try {
      const t = await tr(o.ownerLocale);
      const where = o.kind === "dine_in" ? t("email.table", { table: o.tableLabel ?? "?" }) : t("email.takeaway");
      const params = { seq: o.seq, restaurant: o.restaurantName, minutes, where, total: formatTND(o.totalMillimes) };
      const url = boardUrl(o.ownerLocale, o.restaurantId);
      const res = await sendEmail({
        to: o.ownerEmail,
        subject: t("email.subject", params),
        text: `${t("email.body", params)}\n\n${url}`,
        html: emailLayout({
          title: t("email.subject", params),
          body: `<p>${escapeHtml(t("email.body", params))}</p>`,
          cta: { label: t("email.cta"), url },
          dir: dirFor(uiLocale(o.ownerLocale)),
        }),
      });
      await db.insert(notificationLog).values({
        channel: "email",
        recipient: o.ownerEmail,
        template: escalationTemplate(o.id),
        status: res.ok ? "sent" : "failed",
        error: res.error,
      });
      if (res.ok) sent++;
      else failed++;
    } catch (e) {
      failed++;
      await reportError("order-escalation-email", e, { orderId: o.id });
    }

    try {
      await pushToRestaurant(
        o.restaurantId,
        async (locale) => {
          const t = await tr(locale);
          return {
            title: t("push.pendingTitle", { seq: o.seq, minutes }),
            body: t("push.pendingBody"),
            tag: `${o.restaurantId}:order-${o.seq}`,
            renotify: true,
          };
        },
        { ttlSeconds: 300 },
      );
    } catch (e) {
      await reportError("order-escalation-push", e, { orderId: o.id });
    }
  }
  return { checked: rows.length, sent, failed };
}
