import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { loose } from "@/lib/i18n-dynamic";
import { listAudit } from "@/server/audit";

export default async function AuditPage({ params }: PageProps<"/[locale]/admin/journal">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"], "/admin/journal");
  const t = await getTranslations("auditAdmin");
  const f = await getFormatter();
  const rows = await listAudit();
  const label = (a: string) => (loose(t).has(`actions.${a}`) ? loose(t)(`actions.${a}`) : a);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="p-3 text-start font-medium">{t("when")}</th>
                <th className="p-3 text-start font-medium">{t("who")}</th>
                <th className="p-3 text-start font-medium">{t("what")}</th>
                <th className="hidden p-3 text-start font-medium md:table-cell">{t("ref")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3 whitespace-nowrap tabular-nums">{f.dateTime(r.at, { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="p-3">{r.actor ?? "—"}</td>
                  <td className="p-3">{label(r.action)}</td>
                  <td className="hidden p-3 font-mono text-xs text-muted-foreground md:table-cell" dir="ltr">{r.entityId?.slice(0, 8) ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
