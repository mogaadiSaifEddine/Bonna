import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { designBriefs, orderItems, products, restaurants } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { lt } from "@/lib/i18n-text";
import { getOrderAccess } from "@/server/orders";
import { BriefForm } from "./brief-form";
import { PrintFileForm } from "./print-file-form";

export const metadata = { robots: { index: false, follow: false } };

export default async function BriefPage({ params, searchParams }: PageProps<"/[locale]/suivi/[id]/brief/[itemId]">) {
  const { locale, id, itemId } = await params;
  const sp = await searchParams;
  setRequestLocale(locale as "fr");
  const token = typeof sp.t === "string" ? sp.t : null;
  const access = await getOrderAccess(id, token);
  if (!access) notFound();
  const [item] = await db.select().from(orderItems).where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, id))).limit(1);
  if (!item || !item.designMode) notFound();
  const t = await getTranslations();
  const back = `/suivi/${id}${token ? `?t=${token}` : ""}`;
  const locked = item.designStatus === "approved" || access.order.status === "cancelled";

  const [product] = item.productId ? await db.select().from(products).where(eq(products.id, item.productId)).limit(1) : [];
  const [brief] = await db.select().from(designBriefs).where(eq(designBriefs.orderItemId, item.id)).limit(1);
  const [restaurant] = access.order.restaurantId
    ? await db.select().from(restaurants).where(eq(restaurants.id, access.order.restaurantId)).limit(1)
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <Link href={back} className="text-sm text-muted-foreground hover:underline">
        ← {t("tracking.title", { number: access.order.number })}
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{item.designMode === "we_design" ? t("design.briefTitle") : t("design.fileTitle")}</h1>
        <p className="mt-1 text-muted-foreground">
          {item.quantity} × {lt(item.name, locale)}
        </p>
      </div>
      {item.designMode === "we_design" ? (
        <BriefForm
          orderId={id}
          itemId={item.id}
          token={token}
          locked={locked}
          initial={{
            businessName: brief?.businessName ?? restaurant?.name ?? "",
            texts: brief?.texts ?? "",
            menuContent: brief?.menuContent ?? "",
            colors: brief?.colors?.length ? brief.colors : [restaurant?.primaryColor ?? "#1f2937"],
            style: brief?.style ?? "",
            references: brief?.references ?? "",
            notes: brief?.notes ?? "",
            filesCount: (brief?.logoUploadId ? 1 : 0) + (brief?.assetUploadIds?.length ?? 0),
          }}
          showMenuContent={product?.category === "menu"}
        />
      ) : (
        <PrintFileForm
          orderId={id}
          itemId={item.id}
          token={token}
          locked={locked}
          spec={{ w: product?.specs?.widthMm ?? 0, h: product?.specs?.heightMm ?? 0, bleed: product?.specs?.bleedMm ?? 0 }}
          current={item.printFileUploadId ? { preflight: item.preflight } : null}
        />
      )}
    </div>
  );
}
