import { Check } from "lucide-react";
import Image from "next/image";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { LANDING_IMAGES } from "@/lib/landing-images";
import { LANDING, LANDING_SLUGS, LANDING_UI, type LandingSlug } from "@/lib/landing-content";
import { absoluteUrl, localePath, pageMetadata } from "@/lib/seo";
import { waLink } from "@/lib/whatsapp";
import { contactWhatsapp } from "@/server/contact";

export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => LANDING_SLUGS.map((slug) => ({ locale, slug })));
}

const isSlug = (s: string): s is LandingSlug => (LANDING_SLUGS as readonly string[]).includes(s);

export async function generateMetadata({ params }: PageProps<"/[locale]/solutions/[slug]">) {
  const { locale, slug } = await params;
  if (!isSlug(slug)) return {};
  const p = LANDING[slug];
  return pageMetadata({ path: `/solutions/${slug}`, locale, title: p.title[locale as Locale], description: p.description[locale as Locale] });
}

export default async function LandingPage({ params }: PageProps<"/[locale]/solutions/[slug]">) {
  const { locale: l, slug } = await params;
  if (!isSlug(slug)) notFound();
  setRequestLocale(l as "fr");
  const locale = l as Locale;
  const p = LANDING[slug];
  const ui = LANDING_UI[locale];
  const path = `/solutions/${slug}`;
  const url = absoluteUrl(localePath(path, locale));
  const faqs = p.faqs[locale];
  const imgs = LANDING_IMAGES[slug];
  const wa = await contactWhatsapp();
  const others = LANDING_SLUGS.filter((s) => s !== slug);

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: p.title[locale],
        description: p.description[locale],
        url,
        inLanguage: locale,
        areaServed: { "@type": "Country", name: "Tunisia" },
        provider: { "@type": "LocalBusiness", name: "Bonna", url: absoluteUrl("/") },
      },
      { "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: ui.home, item: absoluteUrl(localePath("/", locale)) },
          { "@type": "ListItem", position: 2, name: p.title[locale] },
        ],
      },
    ],
  };

  return (
    <>
      <JsonLd data={ld} />
      <section className="tile-pattern bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
          <h1 className="text-3xl leading-tight font-bold sm:text-5xl">{p.h1[locale]}</h1>
          <p className="mt-5 max-w-2xl text-lg opacity-90">{p.lead[locale]}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link href={p.cta}>{ui.cta}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/50 bg-transparent text-primary-foreground hover:border-white hover:bg-white/10 hover:text-primary-foreground">
              <a href={waLink(p.title[locale], wa)}>{ui.contact}</a>
            </Button>
          </div>
          </div>
          <Image
            src={imgs.hero.src}
            alt={imgs.hero.alt[locale]}
            priority
            sizes="(min-width: 1024px) 520px, 100vw"
            placeholder="blur"
            className="w-full rounded-3xl object-cover shadow-2xl shadow-black/30 ring-1 ring-white/20"
          />
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-14 px-4 py-14">
        <section>
          <h2 className="text-2xl font-bold sm:text-3xl">{ui.benefits}</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {p.benefits[locale].map((b) => (
              <li key={b.title} className="rounded-2xl border bg-card p-5">
                <h3 className="flex items-start gap-2 font-semibold">
                  <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                  {b.title}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">{b.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          {imgs.gallery.map((g) => (
            <Image
              key={g.alt.en}
              src={g.src}
              alt={g.alt[locale]}
              sizes="(min-width: 896px) 440px, 100vw"
              placeholder="blur"
              className="w-full rounded-2xl object-cover"
            />
          ))}
        </section>

        <section>
          <h2 className="text-2xl font-bold sm:text-3xl">{ui.steps}</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {p.steps[locale].map((s, i) => (
              <li key={s.title} className="rounded-2xl bg-secondary p-5">
                <span className="num flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-2xl font-bold sm:text-3xl">{ui.faq}</h2>
          <div className="mt-6 divide-y rounded-2xl border bg-card">
            {faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer font-medium">{f.q}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-primary p-8 text-center text-primary-foreground">
          <p className="mx-auto max-w-xl text-lg">{ui.ctaText}</p>
          <Button asChild size="lg" className="mt-5 bg-accent text-accent-foreground hover:bg-accent/90">
            <Link href={p.cta}>{ui.cta}</Link>
          </Button>
        </section>

        <nav aria-label={ui.more}>
          <h2 className="text-lg font-semibold">{ui.more}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.map((s) => (
              <li key={s}>
                <Link href={`/solutions/${s}`} className="inline-block rounded-full border px-4 py-2 text-sm hover:border-primary hover:text-primary">
                  {LANDING[s].title[locale]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
