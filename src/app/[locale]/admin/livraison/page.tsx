import { asc } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ZonesEditor } from "@/components/admin/catalogue/zones-editor";
import { db } from "@/db";
import { deliveryZones } from "@/db/schema";
import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "Livraison" };

export default async function DeliveryPage({ params }: PageProps<"/[locale]/admin/livraison">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("catalogueAdmin");
  const zones = await db.select().from(deliveryZones).orderBy(asc(deliveryZones.position), asc(deliveryZones.code));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("delivery")}</h1>
      <p className="text-sm text-muted-foreground">{t("deliveryHint")}</p>
      <ZonesEditor zones={zones} />
    </div>
  );
}
