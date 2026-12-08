import { useLocale, useTranslations } from "next-intl";
import { LANDING, LANDING_SLUGS } from "@/lib/landing-content";
import type { Locale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { BrandMark } from "./brand";

export function SiteFooter() {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  return (
    <footer className="tile-pattern mt-auto bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-[1.4fr_1fr_1.6fr_1fr]">
        <div>
          <div className="flex items-center gap-2 font-heading text-2xl font-bold">
            <span className="rounded-lg bg-background p-1"><BrandMark /></span>
            {t("common.brand")}
          </div>
          <p className="mt-3 max-w-xs text-sm opacity-85">{t("home.footerText")}</p>
        </div>
        <nav aria-label={t("nav.catalogue")} className="flex flex-col gap-2 text-sm">
          <Link href="/produits" className="hover:underline">{t("nav.catalogue")}</Link>
          <Link href="/packs" className="hover:underline">{t("nav.packs")}</Link>
          <Link href="/tarifs" className="hover:underline">{t("nav.pricing")}</Link>
          <Link href="/panier" className="hover:underline">{t("nav.cart")}</Link>
        </nav>
        <nav aria-label="Solutions" className="flex flex-col gap-2 text-sm">
          {LANDING_SLUGS.map((s) => (
            <Link key={s} href={`/solutions/${s}`} className="hover:underline">{LANDING[s].title[locale]}</Link>
          ))}
        </nav>
        <nav aria-label={t("nav.account")} className="flex flex-col gap-2 text-sm">
          <Link href="/compte" className="hover:underline">{t("nav.account")}</Link>
          <Link href="/inscription" className="hover:underline">{t("auth.signUpTitle")}</Link>
        </nav>
      </div>
      <div className="border-t border-white/20">
        <p className="mx-auto max-w-6xl px-4 py-3 text-xs opacity-80">© {new Date().getFullYear()} {t("common.brand")}</p>
      </div>
    </footer>
  );
}
