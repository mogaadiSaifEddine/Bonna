import { CheckCircle2, MessageCircle, MessageSquareText, Printer, QrCode, Truck, UtensilsCrossed } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { waLink } from "@/lib/whatsapp";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("home");

  const offers = [
    { icon: Printer, title: t("offerPrintTitle"), text: t("offerPrintText"), href: "/produits" as const },
    { icon: UtensilsCrossed, title: t("offerMenuTitle"), text: t("offerMenuText"), href: "/packs" as const },
    { icon: QrCode, title: t("offerQrTitle"), text: t("offerQrText"), href: "/produits" as const },
  ];
  const steps = [
    { icon: CheckCircle2, title: t("step1Title"), text: t("step1Text") },
    { icon: MessageSquareText, title: t("step2Title"), text: t("step2Text") },
    { icon: Truck, title: t("step3Title"), text: t("step3Text") },
  ];

  return (
    <>
      <section className="bg-gradient-to-b from-primary/10 to-background">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">{t("heroTitle")}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{t("heroText")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/produits">{t("ctaProducts")}</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/packs">{t("ctaPacks")}</Link>
            </Button>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 pt-12">
        <div className="grid gap-4 sm:grid-cols-3">
          {offers.map(({ icon: Icon, title, text, href }) => (
            <Link key={title} href={href} className="group rounded-xl border p-5 transition hover:border-primary hover:shadow-sm">
              <Icon className="size-7 text-primary" aria-hidden />
              <h2 className="mt-3 font-semibold group-hover:underline">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 pt-10">
        <h2 className="text-xl font-semibold">{t("howTitle")}</h2>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-6 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border p-5">
            <Icon className="size-6 text-primary" aria-hidden />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-14">
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl bg-primary/10 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold">{t("contactTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("paymentNote")}</p>
          </div>
          <Button asChild size="lg">
            <a href={waLink(t("contactMessage"), env().ADMIN_WHATSAPP)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-5" aria-hidden />
              {t("contactCta")}
            </a>
          </Button>
        </div>
      </section>
    </>
  );
}
