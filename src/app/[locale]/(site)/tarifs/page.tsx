import { Check, Minus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { MENU_PLANS, PLAN_FEATURES, yearlySaving, type MenuPlan } from "@/lib/menu-plans";
import { money } from "@/lib/money";
import { absoluteUrl, localePath, pageMetadata } from "@/lib/seo";
import { SETTINGS_DEFAULTS } from "@/lib/settings-defaults";
import { TRIAL_DAYS } from "@/lib/trial";
import { waLink } from "@/lib/whatsapp";
import { contactWhatsapp } from "@/server/contact";
import { getSetting } from "@/server/settings";

export const revalidate = 3600;

const PATH = "/tarifs";
const SIGN_UP = "/inscription";

/** Live plan prices from settings; the defaults when no database is reachable (build). */
async function planPrices() {
  try {
    return await getSetting("menu_plans");
  } catch {
    return SETTINGS_DEFAULTS.menu_plans;
  }
}

export async function generateMetadata({ params }: PageProps<"/[locale]/tarifs">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "pricing" });
  return pageMetadata({ path: PATH, locale, title: t("metaTitle"), description: t("metaDescription", { days: TRIAL_DAYS }) });
}

export default async function PricingPage({ params }: PageProps<"/[locale]/tarifs">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const t = await getTranslations("pricing");
  const ts = await getTranslations("subscriptions");
  const [prices, wa] = await Promise.all([planPrices(), contactWhatsapp()]);

  const rows: { key: "structured" | "qr" | "languages" | "selfEdit" | "design" | "photos" | "timePrices" | "ordering"; value: (p: MenuPlan) => boolean | string }[] = [
    { key: "structured", value: (p) => PLAN_FEATURES[p].structured },
    { key: "qr", value: () => true },
    { key: "languages", value: (p) => t("languagesCount", { count: PLAN_FEATURES[p].languages.length }) },
    { key: "selfEdit", value: (p) => (PLAN_FEATURES[p].canSelfEdit ? true : t("editedByBonna")) },
    { key: "design", value: (p) => PLAN_FEATURES[p].canSelfEdit },
    { key: "photos", value: (p) => PLAN_FEATURES[p].photos },
    { key: "timePrices", value: (p) => PLAN_FEATURES[p].timePrices },
    { key: "ordering", value: (p) => PLAN_FEATURES[p].ordering },
  ];
  const faqs = (["1", "2", "3", "4"] as const).map((n) => ({ q: t(`faq${n}q`), a: t(`faq${n}a`, { days: TRIAL_DAYS }) }));
  const url = absoluteUrl(localePath(PATH, locale));
  const tnd = (m: number) => (m / 1000).toFixed(3);

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: t("metaTitle"),
        description: t("metaDescription", { days: TRIAL_DAYS }),
        url,
        inLanguage: locale,
        areaServed: { "@type": "Country", name: "Tunisia" },
        provider: { "@type": "LocalBusiness", name: "Bonna", url: absoluteUrl("/") },
        offers: MENU_PLANS.flatMap((p) => [
          { "@type": "Offer", name: `${ts(`plans.${p}`)} · ${ts("monthly")}`, price: tnd(prices[p].monthly), priceCurrency: "TND", url },
          { "@type": "Offer", name: `${ts(`plans.${p}`)} · ${ts("yearly")}`, price: tnd(prices[p].yearly), priceCurrency: "TND", url },
        ]),
      },
      { "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t("home"), item: absoluteUrl(localePath("/", locale)) },
          { "@type": "ListItem", position: 2, name: t("title") },
        ],
      },
    ],
  };

  const cell = (v: boolean | string) =>
    typeof v === "string" ? (
      <span className="text-sm">{v}</span>
    ) : v ? (
      <Check className="mx-auto size-5 text-primary" aria-label={t("included")} />
    ) : (
      <Minus className="mx-auto size-5 text-muted-foreground" aria-label={t("notIncluded")} />
    );

  return (
    <>
      <JsonLd data={ld} />
      <section className="tile-pattern bg-primary text-primary-foreground">
        <div className="mx-auto max-w-6xl px-4 py-14 text-center sm:py-20">
          <h1 className="text-3xl leading-tight font-bold sm:text-5xl">{t("title")}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg opacity-90">{t("lead", { days: TRIAL_DAYS })}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link href={SIGN_UP}>{t("cta", { days: TRIAL_DAYS })}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/50 bg-transparent text-primary-foreground hover:border-white hover:bg-white/10 hover:text-primary-foreground">
              <a href={waLink(t("whatsappMessage"), wa)} target="_blank" rel="noopener">{t("whatsapp")}</a>
            </Button>
          </div>
          <p className="mt-4 text-sm opacity-80">{t("noCard")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-14">
        <section aria-labelledby="plans">
          <h2 id="plans" className="sr-only">{t("plansTitle")}</h2>
          <ul className="grid gap-4 md:grid-cols-3">
            {MENU_PLANS.map((p) => {
              const saving = yearlySaving(prices[p]);
              const highlight = p === "standard";
              return (
                <li key={p} className={`flex flex-col rounded-2xl border bg-card p-6 ${highlight ? "border-primary shadow-lg shadow-primary/10" : ""}`}>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-semibold">{ts(`plans.${p}`)}</h3>
                    {highlight ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{t("popular")}</span> : null}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t(`tagline.${p}`)}</p>
                  <p className="mt-5">
                    <span className="text-3xl font-bold tabular-nums">{money(prices[p].monthly)}</span>
                    <span className="text-muted-foreground"> / {t("perMonth")}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("orYearly", { price: money(prices[p].yearly) })}
                    {saving > 0 ? <> · <span className="font-medium text-primary">{t("save", { amount: money(saving) })}</span></> : null}
                  </p>
                  <Button asChild className="mt-6" variant={highlight ? "default" : "outline"}>
                    <Link href={SIGN_UP}>{t("cta", { days: TRIAL_DAYS })}</Link>
                  </Button>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-center text-sm text-muted-foreground">{t("trialNote", { days: TRIAL_DAYS })}</p>
        </section>

        <section aria-labelledby="compare">
          <h2 id="compare" className="text-2xl font-bold sm:text-3xl">{t("compareTitle")}</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[560px] text-start">
              <thead>
                <tr className="border-b">
                  <th scope="col" className="p-4 text-start font-medium">{t("feature")}</th>
                  {MENU_PLANS.map((p) => (
                    <th key={p} scope="col" className="p-4 text-center font-semibold">{ts(`plans.${p}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.key}>
                    <th scope="row" className="p-4 text-start text-sm font-normal">{t(`features.${r.key}`)}</th>
                    {MENU_PLANS.map((p) => (
                      <td key={p} className="p-4 text-center">{cell(r.value(p))}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="p-4 text-start text-sm font-normal">{t("features.price")}</th>
                  {MENU_PLANS.map((p) => (
                    <td key={p} className="p-4 text-center text-sm tabular-nums">
                      {money(prices[p].monthly)} / {t("perMonth")}
                      <div className="text-xs text-muted-foreground">{money(prices[p].yearly)} / {t("perYear")}</div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq" className="text-2xl font-bold sm:text-3xl">{t("faqTitle")}</h2>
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
          <p className="mx-auto max-w-xl text-lg">{t("bottomText", { days: TRIAL_DAYS })}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link href={SIGN_UP}>{t("cta", { days: TRIAL_DAYS })}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/50 bg-transparent text-primary-foreground hover:border-white hover:bg-white/10 hover:text-primary-foreground">
              <a href={waLink(t("whatsappMessage"), wa)} target="_blank" rel="noopener">{t("whatsapp")}</a>
            </Button>
          </div>
          <p className="mt-4 text-sm opacity-80">
            <Link href="/packs" className="underline">{t("packsLink")}</Link>
          </p>
        </section>
      </div>
    </>
  );
}
