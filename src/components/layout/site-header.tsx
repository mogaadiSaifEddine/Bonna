import { ShoppingBag, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { CartCount } from "@/components/cart/cart-count";
import { Link } from "@/i18n/navigation";
import { BrandMark } from "./brand";
import { LocaleSwitcher } from "./locale-switcher";

export function SiteHeader() {
  const t = useTranslations();
  const links = [
    { href: "/produits", label: t("nav.catalogue") },
    { href: "/packs", label: t("nav.packs") },
    { href: "/tarifs", label: t("nav.pricing") },
  ] as const;
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-4">
        <Link href="/" className="flex items-center gap-2 font-heading text-xl font-bold tracking-tight text-foreground">
          <BrandMark />
          {t("common.brand")}
        </Link>
        <nav className="hidden items-center gap-1 text-sm font-medium md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-full px-3 py-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LocaleSwitcher />
          <Link href="/panier" aria-label={t("nav.cart")} className="relative rounded-full p-2.5 hover:bg-secondary">
            <ShoppingBag className="size-5" />
            <CartCount />
          </Link>
          <Link href="/compte" aria-label={t("nav.account")} className="rounded-full p-2.5 hover:bg-secondary">
            <UserRound className="size-5" />
          </Link>
        </div>
      </div>
      <nav className="flex gap-2 overflow-x-auto border-t px-4 py-2 text-sm font-medium md:hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">{l.label}</Link>
        ))}
      </nav>
    </header>
  );
}
