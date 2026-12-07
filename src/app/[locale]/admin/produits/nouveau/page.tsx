import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductEditor } from "@/components/admin/catalogue/product-editor";
import { requireRole } from "@/lib/auth/session";

export default async function NewProductPage({ params }: PageProps<"/[locale]/admin/produits/nouveau">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  const t = await getTranslations("catalogueAdmin");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("newProduct")}</h1>
      <ProductEditor
        data={{
          slug: "", category: "menu", name: {}, description: null, specs: { bleedMm: 3 }, requiresDesign: true, allowOwnFile: true,
          freeRevisions: 2, designFeeMillimes: 0, minQuantity: 1, active: false, position: 0, imageUrl: null, tiers: [], options: [],
        }}
      />
    </div>
  );
}
