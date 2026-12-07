import { getTranslations, setRequestLocale } from "next-intl/server";
import { SettingsForm } from "@/components/admin/catalogue/settings-form";
import { requireRole } from "@/lib/auth/session";
import { getSettings } from "@/server/settings";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage({ params }: PageProps<"/[locale]/admin/parametres">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("settingsAdmin");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <SettingsForm settings={await getSettings()} />
    </div>
  );
}
