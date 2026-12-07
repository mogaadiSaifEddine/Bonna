import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PackEditor } from "@/components/admin/catalogue/pack-editor";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { publicFileUrl } from "@/lib/storage";
import { getPacksByIds } from "@/server/catalogue";
import { packProducts } from "../products";

export default async function EditPackPage({ params }: PageProps<"/[locale]/admin/packs/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  await requireRole(["admin"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await getPacksByIds([id]);
  if (!p) notFound();
  const t = await getTranslations("catalogueAdmin");
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/packs" className="text-sm text-muted-foreground hover:underline">← {t("packs")}</Link>
        <h1 className="text-2xl font-semibold">{lt(p.name, await getLocale())}</h1>
      </div>
      <PackEditor
        products={await packProducts()}
        data={{
          id: p.id, slug: p.slug, name: p.name, description: p.description, priceMillimes: p.priceMillimes, menuPlan: p.menuPlan, menuMonths: p.menuMonths,
          active: p.active, position: p.position, imageUrl: p.imageUploadId ? publicFileUrl(p.imageUploadId) : null,
          componentsValueMillimes: p.componentsValueMillimes, items: p.items.map((i) => ({ productId: i.product.id, quantity: i.quantity, options: i.options })),
        }}
      />
    </div>
  );
}
