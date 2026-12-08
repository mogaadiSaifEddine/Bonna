import { getTranslations, setRequestLocale } from "next-intl/server";
import { SubscriptionStateBadge } from "@/components/restaurants/state-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { money } from "@/lib/money";
import { daysLeft, todayInTunis } from "@/lib/subscription";
import { waLink } from "@/lib/whatsapp";
import { listSubscriptionsAdmin } from "@/server/subscriptions";

export const metadata = { title: "Abonnements" };
const FILTERS = ["expiring", "expired", "all"] as const;

export default async function SubscriptionsPage({ params, searchParams }: PageProps<"/[locale]/admin/abonnements">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f === sp.filter) ?? "expiring";
  const t = await getTranslations("subscriptions");
  const rows = await listSubscriptionsAdmin(filter);
  const today = todayInTunis();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <nav className="flex gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={`/admin/abonnements?filter=${f}`}
            aria-current={f === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${f === filter ? "bg-primary text-primary-foreground" : ""}`}
          >
            {t(`filters.${f}`)}
          </Link>
        ))}
      </nav>
      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("restaurant")}</TableHead>
              <TableHead>{t("plan")}</TableHead>
              <TableHead>{t("endsOn")}</TableHead>
              <TableHead>{t("status")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("amount")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">{t("emptyList")}</TableCell></TableRow>
            ) : rows.map(({ s, restaurantName, ownerName, ownerWhatsapp, ownerPhone, state }) => {
              const left = daysLeft(s.endsOn, today);
              const phone = ownerWhatsapp ?? ownerPhone;
              return (
                <TableRow key={s.id}>
                  <TableCell>
                    <Link href={`/admin/restaurants/${s.restaurantId}`} className="font-medium hover:underline">{restaurantName}</Link>
                    <div className="text-xs text-muted-foreground">{ownerName}</div>
                  </TableCell>
                  <TableCell>{t(`plans.${s.plan}`)} · {s.trial ? t("trial") : t(s.billingCycle)}</TableCell>
                  <TableCell className="tabular-nums">
                    {s.endsOn}
                    <div className="text-xs text-muted-foreground">{left >= 0 ? t("daysLeft", { count: left }) : t("daysAgo", { count: -left })}</div>
                  </TableCell>
                  <TableCell><SubscriptionStateBadge state={state} /></TableCell>
                  <TableCell className="hidden md:table-cell">{money(s.priceMillimes)}</TableCell>
                  <TableCell className="space-x-2 text-end whitespace-nowrap">
                    {phone ? (
                      <a
                        className="text-sm text-primary underline"
                        target="_blank"
                        rel="noopener"
                        href={waLink(t("reminderMessage", { name: restaurantName, date: s.endsOn }), phone)}
                      >
                        {t("remind")}
                      </a>
                    ) : null}
                    <Link className="text-sm underline" href={`/admin/restaurants/${s.restaurantId}`}>{t("renew")}</Link>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
