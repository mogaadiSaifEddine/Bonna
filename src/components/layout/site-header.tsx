import { ShoppingBag, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { CartCount } from "@/components/cart/cart-count";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./locale-switcher";

export function SiteHeader() {
  const t = useTranslations();
  const links = [
    { href: "/produits", label: t("nav.catalogue") },
    { href: "/packs", label: t("nav.packs") },
  ] as const;
  return (
    <header className="sticky top-0 z-40 border-b border-foreground/80 bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
        <Link href="/" className="flex items-baseline gap-0.5 font-heading text-2xl font-bold lowercase tracking-tight">
          {t("common.brand")}
          <span aria-hidden className="size-2 translate-y-px bg-primary" />
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="underline-offset-8 decoration-2 decoration-primary hover:underline">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LocaleSwitcher />
          <Link href="/panier" aria-label={t("nav.cart")} className="relative rounded-md p-2 hover:bg-muted">
            <ShoppingBag className="size-5" strokeWidth={1.75} />
            <CartCount />
          </Link>
          <Link href="/compte" aria-label={t("nav.account")} className="rounded-md p-2 hover:bg-muted">
            <UserRound className="size-5" strokeWidth={1.75} />
          </Link>
        </div>
      </div>
      <nav className="flex gap-5 overflow-x-auto border-t px-4 py-2 text-sm font-medium md:hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href}>{l.label}</Link>
        ))}
      </nav>
    </header>
  );
}
