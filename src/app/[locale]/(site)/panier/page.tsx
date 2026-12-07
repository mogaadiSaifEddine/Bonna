import { getTranslations, setRequestLocale } from "next-intl/server";
import { CartView } from "./cart-view";

export async function generateMetadata({ params }: PageProps<"/[locale]/panier">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "cart" });
  return { title: t("title"), robots: { index: false } };
}

export default async function CartPage({ params }: PageProps<"/[locale]/panier">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("cart");
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <CartView />
    </div>
  );
}
