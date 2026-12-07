import { eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { EditLinkForm } from "@/components/links/link-forms";
import { NfcPanel } from "@/components/templates/nfc-panel";
import { QrDesigner } from "@/components/links/qr-designer";
import { ScanStatsView } from "@/components/links/scan-stats";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { restaurants } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import type { QrTemplateData } from "@/lib/templates";
import { requireRole } from "@/lib/auth/session";
import { nfcFit } from "@/lib/links";
import { listTemplates, templateView } from "@/server/templates";
import { linkViewAccess, scanStats, shortUrl } from "@/server/links";

export default async function AdminLinkPage({ params }: PageProps<"/[locale]/admin/liens/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  const access = await linkViewAccess(user, id);
  if (!access) notFound();
  const { link } = access;
  const t = await getTranslations("links");
  const [r] = access.restaurantId ? await db.select().from(restaurants).where(eq(restaurants.id, access.restaurantId)).limit(1) : [];
  const url = shortUrl(link.code);
  const fit = nfcFit(url);
  const stats = await scanStats([link.id]);
  const nfcTemplates = (await listTemplates("nfc", user)).map((x) => templateView(x, user, locale));
  const qrTemplates = (await listTemplates("qr", user)).map((x) => ({ ...templateView(x, user, locale), data: x.data as QrTemplateData }));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/admin/liens" className="text-sm text-muted-foreground hover:underline">← {t("title")}</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{link.label || link.code}</h1>
          <Badge variant="secondary">{t(`kinds.${link.kind}`)}</Badge>
          {access.restaurantName && r ? <Link href={`/admin/restaurants/${r.id}/liens`} className="text-sm text-primary hover:underline">{access.restaurantName}</Link> : null}
        </div>
        <p className="font-mono text-sm" dir="ltr">{url}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <EditLinkForm link={link} />
          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="text-lg font-semibold">{t("nfc.title")}</h2>
            <p className="text-sm">{t("nfc.write")} <code className="rounded bg-muted px-1" dir="ltr">{url}</code></p>
            <p className="text-sm">{fit.fitsNtag213 ? t("nfc.fits", { bytes: fit.bytes }) : t("nfc.tooLong", { bytes: fit.bytes })}</p>
            <p className="text-xs text-muted-foreground">{t("nfc.hint")}</p>
          </section>
          <NfcPanel templates={nfcTemplates} bytes={fit.bytes} isAdmin={user.role === "admin"} />
          {link.kind === "review" ? <p className="rounded-xl bg-muted p-4 text-xs text-muted-foreground">{t("reviewCompliance")}</p> : null}
        </div>
        <QrDesigner linkId={link.id} hasLogo={!!r?.logoUploadId} hasWifi={link.kind === "wifi" && !!r?.wifiSsid} defaultFg={r?.primaryColor ?? "#000000"} templates={qrTemplates} isAdmin={user.role === "admin"} />
      </div>
      <ScanStatsView stats={stats} />
    </div>
  );
}
