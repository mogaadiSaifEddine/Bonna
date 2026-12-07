import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { deliveryZones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { activeProvider } from "@/lib/payments";
import { getClientForUser } from "@/server/clients";
import { CheckoutForm } from "./checkout-form";

export async function generateMetadata({ params }: PageProps<"/[locale]/commande">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "checkout" });
  return { title: t("title"), robots: { index: false } };
}

export default async function CheckoutPage({ params }: PageProps<"/[locale]/commande">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("checkout");
  const zones = await db.select().from(deliveryZones).where(eq(deliveryZones.active, true)).orderBy(asc(deliveryZones.position));
  const user = await getCurrentUser();
  const client = user?.role === "client" ? await getClientForUser(user.id) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <CheckoutForm
        locale={locale as "fr"}
        zones={zones.map((z) => ({ code: z.code, name: lt(z.name, locale), fee: z.feeMillimes }))}
        onlinePayment={!!activeProvider()}
        prefill={
          user?.role === "client"
            ? {
                name: user.name,
                email: user.email,
                phone: client?.phone ?? "",
                governorate: client?.governorate ?? "",
                city: client?.city ?? "",
                address: client?.address ?? "",
                businessName: client?.companyName ?? "",
              }
            : null
        }
      />
    </div>
  );
}
