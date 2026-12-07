import { ShoppingBag, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { CartCount } from "@/components/cart/cart-count";
import { LocaleSwitcher } from "./locale-switcher";

export function SiteHeader() {
  const t = useTranslations();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="text-lg font-bold tracking-tight text-primary">
          {t("common.brand")}
        </Link>
        <nav className="hidden items-center gap-4 text-sm md:flex">
          <Link href="/produits" className="hover:text-primary">{t("nav.catalogue")}</Link>
          <Link href="/packs" className="hover:text-primary">{t("nav.packs")}</Link>
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <LocaleSwitcher />
          <Link href="/panier" aria-label={t("nav.cart")} className="relative rounded-md p-2 hover:bg-muted">
            <ShoppingBag className="size-5" />
            <CartCount />
          </Link>
          <Link href="/compte" aria-label={t("nav.account")} className="rounded-md p-2 hover:bg-muted">
            <UserRound className="size-5" />
          </Link>
        </div>
      </div>
      <nav className="flex gap-4 overflow-x-auto border-t px-4 py-2 text-sm md:hidden">
        <Link href="/produits">{t("nav.catalogue")}</Link>
        <Link href="/packs">{t("nav.packs")}</Link>
      </nav>
    </header>
  );
}
