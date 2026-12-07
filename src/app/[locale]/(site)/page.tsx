import { ArrowUpRight, MessageCircle, Nfc, Printer, UtensilsCrossed } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import Image from "next/image";
import { appUrl } from "@/lib/env";
import { SHOWCASE } from "@/lib/landing-images";
import { LANDING } from "@/lib/landing-content";
import { contactWhatsapp } from "@/server/contact";
import type { Locale } from "@/i18n/routing";
import { qrSvg } from "@/lib/qr";
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, localePath, pageMetadata } from "@/lib/seo";
import { waLink } from "@/lib/whatsapp";

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "meta" });
  return pageMetadata({ path: "/", locale, title: t("title"), description: t("description") });
}

export const revalidate = 3600;

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("home");
  const wa = await contactWhatsapp();
  const qr = qrSvg(`${appUrl()}/produits`, { fg: "#0f1b4d", bg: "#ffffff", margin: 1 });

  const steps = [
    { title: t("step1Title").replace(/^\d+\.\s*/, ""), text: t("step1Text") },
    { title: t("step2Title").replace(/^\d+\.\s*/, ""), text: t("step2Text") },
    { title: t("step3Title").replace(/^\d+\.\s*/, ""), text: t("step3Text") },
  ];
  const faqs = (["1", "2", "3", "4"] as const).map((n) => ({ q: t(`faq${n}q`), a: t(`faq${n}a`) }));

  const home = absoluteUrl(localePath("/", locale));
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LocalBusiness",
        "@id": `${absoluteUrl("/")}#org`,
        name: "Bonna",
        url: home,
        description: (await getTranslations({ locale: locale as "fr", namespace: "meta" }))("description"),
        areaServed: { "@type": "Country", name: "Tunisia" },
        priceRange: "$$",
        availableLanguage: ["fr", "ar", "en"],
      },
      { "@type": "WebSite", name: "Bonna", url: home, inLanguage: locale, publisher: { "@id": `${absoluteUrl("/")}#org` } },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };

  return (
    <>
      <JsonLd data={ld} />
      <section className="tile-pattern relative overflow-hidden bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-medium">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              {t("kicker")}
            </p>
            <h1 className="text-4xl leading-[1.08] font-bold sm:text-5xl lg:text-[3.4rem]">{t("heroTitle")}</h1>
            <p className="mt-5 max-w-xl text-lg opacity-90">{t("heroText")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
                <Link href="/produits">{t("ctaProducts")}</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-white/50 bg-transparent text-primary-foreground hover:border-white hover:bg-white/10 hover:text-primary-foreground">
                <Link href="/packs">{t("ctaPacks")}</Link>
              </Button>
            </div>
          </div>

          {/* A digital menu on a phone, next to the printed stand that opens it. */}
          <div className="relative mx-auto h-[26rem] w-full max-w-sm" aria-hidden>
            <div dir="ltr" className="absolute start-4 top-0 w-52 rotate-[-4deg] rounded-[2rem] border-[7px] border-white bg-white text-foreground shadow-2xl shadow-black/30">
              <div className="rounded-t-[1.4rem] bg-foreground px-4 pt-6 pb-3 text-background">
                <div className="font-heading text-base font-bold">Dar Yasmine</div>
                <div className="text-[10px] opacity-70">FR · AR · EN</div>
              </div>
              <ul className="divide-y px-3 text-[11px]">
                {[["Couscous au poisson", "24,000"], ["Brik à l'œuf", "6,500"], ["Ojja merguez", "18,000"], ["Salade méchouia", "9,000"]].map(([n, p]) => (
                  <li key={n} className="flex justify-between gap-2 py-2.5"><span>{n}</span><span className="num font-semibold">{p}</span></li>
                ))}
              </ul>
              <div className="h-4" />
            </div>
            <div dir="ltr" className="absolute end-2 top-24 w-36 rotate-3 rounded-2xl bg-white p-3 shadow-xl shadow-black/25">
              <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
              <div className="mt-1.5 text-center text-[10px] font-semibold text-foreground">Scannez · Avis · Menu</div>
            </div>
            <div dir="ltr" className="absolute start-24 bottom-2 w-56 rotate-[-2deg] rounded-xl bg-accent p-4 text-accent-foreground shadow-xl shadow-black/25">
              <div className="text-[10px] font-semibold tracking-wider uppercase opacity-70">Carte de visite</div>
              <div className="mt-3 font-heading text-lg leading-tight font-bold">Dar Yasmine</div>
              <div className="num text-xs">+216 71 000 000</div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid gap-4 md:grid-cols-6">
          <Link href="/produits" className="group flex flex-col justify-between gap-10 rounded-3xl bg-secondary p-7 md:col-span-3 md:row-span-2">
            <Printer className="size-9 text-primary" strokeWidth={1.5} aria-hidden />
            <div>
              <h2 className="text-2xl font-bold">{t("offerPrintTitle")}</h2>
              <p className="mt-2 max-w-sm text-muted-foreground">{t("offerPrintText")}</p>
              <span className="mt-5 inline-flex items-center gap-1 font-semibold text-primary">{t("ctaProducts")}<ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100" aria-hidden /></span>
            </div>
          </Link>
          <Link href="/packs" className="group rounded-3xl bg-accent p-7 text-accent-foreground md:col-span-3">
            <UtensilsCrossed className="size-8" strokeWidth={1.5} aria-hidden />
            <h2 className="mt-6 text-xl font-bold">{t("offerMenuTitle")}</h2>
            <p className="mt-2 text-sm opacity-85">{t("offerMenuText")}</p>
          </Link>
          <Link href="/produits" className="group rounded-3xl bg-foreground p-7 text-background md:col-span-3">
            <Nfc className="size-8 text-accent" strokeWidth={1.5} aria-hidden />
            <h2 className="mt-6 text-xl font-bold">{t("offerQrTitle")}</h2>
            <p className="mt-2 text-sm opacity-80">{t("offerQrText")}</p>
          </Link>
        </div>

        <dl className="mt-10 grid divide-y rounded-3xl border sm:grid-cols-3 sm:divide-x sm:divide-y-0 rtl:sm:divide-x-reverse">
          {[
            ["24", t("factGov")],
            ["3", t("factLang")],
            ["0", t("factReprint")],
          ].map(([n, label]) => (
            <div key={label} className="p-6">
              <dt className="num font-heading text-5xl font-bold text-primary">{n}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-3xl font-bold">{t("showcaseTitle")}</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t("showcaseText")}</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {SHOWCASE.map((s, i) => (
            <li key={s.slug} className={i === 0 ? "sm:col-span-2 lg:col-span-4 lg:row-span-2" : "lg:col-span-2"}>
              <Link href={`/solutions/${s.slug}`} className="group relative block h-full overflow-hidden rounded-3xl">
                <Image
                  src={s.image.src}
                  alt={s.image.alt[locale as Locale]}
                  sizes={i === 0 ? "(min-width: 1024px) 760px, 100vw" : "(min-width: 1024px) 380px, 100vw"}
                  placeholder="blur"
                  className="h-full min-h-56 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-4 pt-12 text-sm font-semibold text-white">
                  <span className="line-clamp-2">{LANDING[s.slug].title[locale as Locale]}</span>
                  <ArrowUpRight className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-secondary">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-3xl font-bold">{t("howTitle")}</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl bg-card p-6">
                <span className="num flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1fr_1.5fr]">
        <h2 className="text-3xl font-bold">{t("faqTitle")}</h2>
        <div className="divide-y rounded-2xl border">
          {faqs.map((f) => (
            <details key={f.q} className="group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {f.q}
                <span aria-hidden className="text-xl leading-none text-primary transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-accent p-8 text-accent-foreground sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold">{t("contactTitle")}</h2>
            <p className="mt-1 text-sm opacity-80">{t("paymentNote")}</p>
          </div>
          <Button asChild size="lg" className="bg-foreground text-background hover:bg-foreground/85">
            <a href={waLink(t("contactMessage"), wa)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-5" aria-hidden />
              {t("contactCta")}
            </a>
          </Button>
        </div>
      </section>
    </>
  );
}
