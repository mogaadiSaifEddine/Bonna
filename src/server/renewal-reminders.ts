import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clients, notificationLog, restaurants, subscriptions, users } from "@/db/schema";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { todayInTunis } from "@/lib/subscription";
import { latestPerRestaurant, reminderDue } from "@/lib/trial";

/** Days before the end date on which the owner is reminded. */
export const REMINDER_DAYS = [14, 7, 1] as const;

type Copy = { subject: (n: string, d: number) => string; body: (n: string, d: number, end: string) => string; cta: string; dir: "ltr" | "rtl" };

const TRIAL_COPY: Record<string, Copy> = {
  fr: {
    subject: (n, d) => `Votre essai gratuit pour ${n} se termine dans ${d} jour${d > 1 ? "s" : ""}`,
    body: (n, d, end) => `L'essai gratuit du menu digital « ${n} » se termine le ${end} (dans ${d} jour${d > 1 ? "s" : ""}). Choisissez une formule pour que votre menu reste en ligne.`,
    cta: "Choisir ma formule",
    dir: "ltr",
  },
  en: {
    subject: (n, d) => `Your free trial for ${n} ends in ${d} day${d > 1 ? "s" : ""}`,
    body: (n, d, end) => `The free digital menu trial for "${n}" ends on ${end} (in ${d} day${d > 1 ? "s" : ""}). Choose a plan to keep your menu online.`,
    cta: "Choose my plan",
    dir: "ltr",
  },
  ar: {
    subject: (n, d) => `تنتهي الفترة التجريبية المجانية لـ ${n} خلال ${d} يوم`,
    body: (n, d, end) => `تنتهي الفترة التجريبية المجانية للقائمة الرقمية «${n}» بتاريخ ${end} (خلال ${d} يوم). اختاروا باقة لتبقى قائمتكم متاحة على الإنترنت.`,
    cta: "اختيار باقتي",
    dir: "rtl",
  },
};

const COPY: Record<string, Copy> = {
  fr: {
    subject: (n, d) => `Votre menu digital ${n} expire dans ${d} jour${d > 1 ? "s" : ""}`,
    body: (n, d, end) => `L'abonnement du menu digital « ${n} » se termine le ${end} (dans ${d} jour${d > 1 ? "s" : ""}). Renouvelez-le pour que vos clients continuent à le consulter.`,
    cta: "Voir mon abonnement",
    dir: "ltr",
  },
  en: {
    subject: (n, d) => `Your digital menu ${n} expires in ${d} day${d > 1 ? "s" : ""}`,
    body: (n, d, end) => `The digital menu subscription for "${n}" ends on ${end} (in ${d} day${d > 1 ? "s" : ""}). Renew it so your customers can keep using it.`,
    cta: "View my subscription",
    dir: "ltr",
  },
  ar: {
    subject: (n, d) => `ينتهي اشتراك قائمتكم الرقمية ${n} خلال ${d} يوم`,
    body: (n, d, end) => `ينتهي اشتراك القائمة الرقمية «${n}» بتاريخ ${end} (خلال ${d} يوم). جدّدوه لكي يواصل حرفاؤكم الاطلاع عليها.`,
    cta: "عرض اشتراكي",
    dir: "rtl",
  },
};

/** Emails each restaurant owner once per threshold (14 / 7 / 1 days before the end). */
export async function sendRenewalReminders(today = todayInTunis()) {
  const rows = await db
    .select({ s: subscriptions, name: restaurants.name, restaurantId: restaurants.id, email: users.email, locale: users.locale })
    .from(subscriptions)
    .innerJoin(restaurants, eq(restaurants.id, subscriptions.restaurantId))
    .innerJoin(clients, eq(clients.id, restaurants.clientId))
    .innerJoin(users, eq(users.id, clients.userId))
    .where(and(eq(subscriptions.status, "active")));

  // Only the latest subscription of each restaurant matters (older rows were superseded).
  const latest = new Set(latestPerRestaurant(rows.map((r) => r.s)).map((x) => x.id));
  const due = rows
    .filter((r) => latest.has(r.s.id))
    .flatMap((r) => {
      const d = reminderDue(r.s, today, REMINDER_DAYS);
      return d ? [{ ...r, ...d }] : [];
    });
  if (due.length === 0) return { checked: rows.length, sent: 0, skipped: 0, failed: 0 };

  const templates = due.map((r) => `${r.kind}:${r.s.id}:${r.s.endsOn}:${r.left}`);
  const already = new Set(
    (await db.select({ t: notificationLog.template }).from(notificationLog).where(and(inArray(notificationLog.template, templates), eq(notificationLog.status, "sent")))).map((x) => x.t),
  );

  let sent = 0, skipped = 0, failed = 0;
  for (const [i, r] of due.entries()) {
    if (already.has(templates[i])) { skipped++; continue; }
    const copy = r.kind === "trial" ? TRIAL_COPY : COPY;
    const c = copy[r.locale] ?? copy.fr;
    const res = await sendEmail({
      to: r.email,
      subject: c.subject(r.name, r.left),
      text: `${c.body(r.name, r.left, r.s.endsOn)}\n\n${appUrl()}/compte/restaurants/${r.restaurantId}`,
      html: emailLayout({
        title: c.subject(r.name, r.left),
        body: `<p>${escapeHtml(c.body(r.name, r.left, r.s.endsOn))}</p>`,
        cta: { label: c.cta, url: `${appUrl()}/compte/restaurants/${r.restaurantId}` },
        dir: c.dir,
      }),
    });
    await db.insert(notificationLog).values({ channel: "email", recipient: r.email, template: templates[i], status: res.ok ? "sent" : "failed", error: res.error });
    if (res.ok) sent++; else failed++;
  }
  return { checked: rows.length, sent, skipped, failed };
}
