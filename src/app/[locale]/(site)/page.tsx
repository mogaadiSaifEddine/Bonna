import { ArrowUpRight, MessageCircle } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { appUrl, env } from "@/lib/env";
import { qrSvg } from "@/lib/qr";
import { waLink } from "@/lib/whatsapp";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("home");
  const qr = qrSvg(`${appUrl()}/produits`, { fg: "#1c1814", bg: "#ffffff", margin: 1 });

  const offers = [
    { n: "01", title: t("offerPrintTitle"), text: t("offerPrintText"), href: "/produits" as const },
    { n: "02", title: t("offerMenuTitle"), text: t("offerMenuText"), href: "/packs" as const },
    { n: "03", title: t("offerQrTitle"), text: t("offerQrText"), href: "/produits" as const },
  ];
  const steps = [
    { title: t("step1Title"), text: t("step1Text") },
    { title: t("step2Title"), text: t("step2Text") },
    { title: t("step3Title"), text: t("step3Text") },
  ];

  return (
    <>
      <section className="border-b">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:py-20 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="mb-4 inline-block border border-foreground px-2 py-0.5 text-xs font-semibold tracking-wide uppercase">{t("kicker")}</p>
            <h1 className="text-4xl leading-[1.05] font-bold sm:text-6xl">{t("heroTitle")}</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">{t("heroText")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild size="lg">
                <Link href="/produits">{t("ctaProducts")}</Link>
              </Button>
              <Link href="/packs" className="inline-flex items-center gap-1 font-medium underline decoration-primary decoration-2 underline-offset-8">
                {t("ctaPacks")}
                <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </div>
          </div>

          {/* A proof sheet: the products themselves, laid out like a print job. */}
          <div className="crop-marks paper-grid relative mx-auto aspect-[5/4] w-full max-w-md p-6" aria-hidden>
            <div dir="ltr" className="proof-shadow absolute start-6 top-6 w-44 -rotate-3 border border-foreground bg-card p-3">
              <div className="font-heading text-lg leading-none font-bold lowercase">bonna<span className="text-primary">.</span></div>
              <div className="mt-6 h-px bg-foreground" />
              <div className="mt-2 space-y-1.5 text-[10px] tracking-wide uppercase">
                <div className="flex justify-between"><span>Couscous</span><span className="num">24,000</span></div>
                <div className="flex justify-between"><span>Brik</span><span className="num">6,500</span></div>
                <div className="flex justify-between"><span>Ojja</span><span className="num">18,000</span></div>
              </div>
            </div>
            <div dir="ltr" className="proof-shadow absolute end-6 top-14 w-36 rotate-2 border border-foreground bg-white p-2.5">
              <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
              <div className="mt-1.5 text-center text-[9px] font-semibold tracking-widest uppercase">Scan · Avis · Menu</div>
            </div>
            <div dir="ltr" className="proof-shadow absolute start-16 bottom-6 w-52 rotate-1 border border-foreground bg-primary p-3 text-primary-foreground">
              <div className="text-[10px] tracking-widest uppercase">Carte de visite</div>
              <div className="mt-3 font-heading text-xl leading-tight font-bold">Dar Yasmine</div>
              <div className="num mt-1 text-xs opacity-90">+216 71 000 000</div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <ol className="grid gap-px overflow-hidden border border-foreground bg-foreground sm:grid-cols-3">
          {offers.map((o) => (
            <li key={o.n} className="bg-background">
              <Link href={o.href} className="group flex h-full flex-col gap-3 p-6 transition-colors hover:bg-card">
                <span className="num font-heading text-5xl font-bold text-primary">{o.n}</span>
                <h2 className="text-xl font-semibold">{o.title}</h2>
                <p className="text-sm text-muted-foreground">{o.text}</p>
                <ArrowUpRight className="mt-auto size-5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14">
        <h2 className="text-2xl font-bold sm:text-3xl">{t("howTitle")}</h2>
        <ol className="mt-6 grid gap-8 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="border-t-2 border-foreground pt-4">
              <span className="num text-sm font-semibold text-primary">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-1 text-lg font-semibold">{s.title.replace(/^\d+\.\s*/, "")}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-foreground text-background">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-4 py-10 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold">{t("contactTitle")}</h2>
            <p className="mt-1 text-sm opacity-80">{t("paymentNote")}</p>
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
