import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function SiteFooter() {
  const t = useTranslations();
  return (
    <footer className="mt-auto border-t-2 border-foreground bg-background">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <div className="flex items-baseline gap-0.5 font-heading text-3xl font-bold lowercase tracking-tight">
            {t("common.brand")}
            <span aria-hidden className="size-2.5 translate-y-px bg-primary" />
          </div>
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">{t("home.paymentNote")}</p>
        </div>
        <nav aria-label={t("nav.catalogue")} className="flex flex-col gap-2 text-sm">
          <Link href="/produits" className="hover:underline">{t("nav.catalogue")}</Link>
          <Link href="/packs" className="hover:underline">{t("nav.packs")}</Link>
          <Link href="/panier" className="hover:underline">{t("nav.cart")}</Link>
        </nav>
        <nav aria-label={t("nav.account")} className="flex flex-col gap-2 text-sm">
          <Link href="/compte" className="hover:underline">{t("nav.account")}</Link>
          <Link href="/inscription" className="hover:underline">{t("auth.signUpTitle")}</Link>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-3 text-xs text-muted-foreground">© {new Date().getFullYear()} {t("common.brand")}</p>
      </div>
    </footer>
  );
}
