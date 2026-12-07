import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/admin/catalogue/product-editor";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { publicFileUrl } from "@/lib/storage";
import { getProductsByIds } from "@/server/catalogue";

export default async function EditProductPage({ params }: PageProps<"/[locale]/admin/produits/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await getProductsByIds([id]);
  if (!p) notFound();
  const t = await getTranslations("catalogueAdmin");
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/produits" className="text-sm text-muted-foreground hover:underline">← {t("products")}</Link>
        <h1 className="text-2xl font-semibold">{lt(p.name, await getLocale())}</h1>
      </div>
      <ProductEditor
        data={{
          id: p.id, slug: p.slug, category: p.category, name: p.name, description: p.description, specs: p.specs, requiresDesign: p.requiresDesign,
          allowOwnFile: p.allowOwnFile, freeRevisions: p.freeRevisions, designFeeMillimes: p.designFeeMillimes, minQuantity: p.minQuantity,
          active: p.active, position: p.position, imageUrl: p.imageUploadId ? publicFileUrl(p.imageUploadId) : null, tiers: p.tiers,
          options: p.options.map((o) => ({ group: o.group, code: o.code, label: o.label, priceMode: o.priceMode, value: o.value, isDefault: o.isDefault })),
        }}
      />
    </div>
  );
}
