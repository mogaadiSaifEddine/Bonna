import { getTranslations, setRequestLocale } from "next-intl/server";
import { PackEditor } from "@/components/admin/catalogue/pack-editor";
import { requireRole } from "@/lib/auth/session";
import { packProducts } from "../products";

export default async function NewPackPage({ params }: PageProps<"/[locale]/admin/packs/nouveau">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("catalogueAdmin");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("newPack")}</h1>
      <PackEditor
        products={await packProducts()}
        data={{ slug: "", name: {}, description: null, priceMillimes: 0, menuPlan: null, menuMonths: null, active: false, position: 0, imageUrl: null, componentsValueMillimes: null, items: [] }}
      />
    </div>
  );
}
