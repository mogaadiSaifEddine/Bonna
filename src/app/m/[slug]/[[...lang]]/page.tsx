/* eslint-disable @next/next/no-img-element -- images are already optimized WebP served from /api/files */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { OpeningHours } from "@/db/schema";
import { appUrl } from "@/lib/env";
import { lt } from "@/lib/i18n-text";
import { LANGUAGE_NAMES, MENU_DICT, readableOn } from "@/lib/menu-i18n";
import { PLAN_FEATURES, publishedLanguages } from "@/lib/menu-plans";
import { money } from "@/lib/money";
import { publicFileUrl } from "@/lib/storage";
import { waLink } from "@/lib/whatsapp";
import type { MenuLocale } from "@/i18n/routing";
import { MenuFilter } from "./menu-filter";
import { getPublicMenu, listPublishedSlugs, type Translations } from "@/server/menus";

export const revalidate = 3600; // also revalidated on every edit
export const dynamicParams = true;

export async function generateStaticParams() {
  try {
    const rows = await listPublishedSlugs();
    return rows.flatMap((r) => [{ slug: r.slug, lang: [] as string[] }, ...r.languages.map((l) => ({ slug: r.slug, lang: [l] }))]);
  } catch {
    return []; // no DB at build time: render on first request
  }
}

async function load(params: PageProps<"/m/[slug]/[[...lang]]">["params"]) {
  const { slug, lang } = await params;
  if ((lang?.length ?? 0) > 1) notFound();
  const data = await getPublicMenu(slug);
  if (!data) notFound();
  const languages = publishedLanguages(data.plan, data.menu?.languages ?? ["fr"], data.menu?.defaultLanguage ?? "fr");
  const locale = (lang?.[0] ?? languages[0]) as MenuLocale;
  if (!languages.includes(locale)) notFound();
  return { ...data, languages, locale };
}

export async function generateMetadata({ params }: PageProps<"/m/[slug]/[[...lang]]">): Promise<Metadata> {
  const { restaurant, locale, languages, online } = await load(params);
  const t = MENU_DICT[locale];
  const base = `/m/${restaurant.slug}`;
  return {
    metadataBase: new URL(appUrl()),
    title: `${restaurant.name} · ${t.menu}`,
    description: lt(restaurant.tagline, locale) || `${t.menu} — ${restaurant.name}`,
    robots: online ? undefined : { index: false },
    alternates: {
      canonical: locale === languages[0] ? base : `${base}/${locale}`,
      languages: Object.fromEntries(languages.map((l, i) => [l, i === 0 ? base : `${base}/${l}`])),
    },
    openGraph: restaurant.coverUploadId ? { images: [publicFileUrl(restaurant.coverUploadId)] } : undefined,
  };
}

const tr = (t: Translations, locale: string, fallback: string) => t[locale] ?? t[fallback] ?? Object.values(t)[0] ?? { name: "", description: null };
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export default async function PublicMenuPage({ params }: PageProps<"/m/[slug]/[[...lang]]">) {
  const { restaurant: r, menu, plan, online, categories, languages, locale } = await load(params);
  const t = MENU_DICT[locale];
  const features = PLAN_FEATURES[plan];
  const fallback = languages[0];
  const primary = r.primaryColor;
  const onPrimary = readableOn(primary);
  const base = `/m/${r.slug}`;
  const hours = (r.openingHours ?? {}) as OpeningHours;
  const reviewUrl = r.googlePlaceId ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(r.googlePlaceId)}` : null;
  const wa = r.whatsapp ? waLink("", r.whatsapp) : null;

  const header = (
    <header style={{ backgroundColor: primary, color: onPrimary }}>
      {r.coverUploadId && online ? (
        <img src={publicFileUrl(r.coverUploadId)} alt="" width={1600} height={600} fetchPriority="high" className="h-40 w-full object-cover sm:h-56" />
      ) : null}
      <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-5">
        {r.logoUploadId ? (
          <img src={publicFileUrl(r.logoUploadId)} alt={r.name} width={64} height={64} className="size-16 shrink-0 rounded-full bg-white object-cover" />
        ) : null}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{r.name}</h1>
          {lt(r.tagline, locale) ? <p className="text-sm opacity-90">{lt(r.tagline, locale)}</p> : null}
        </div>
      </div>
      {languages.length > 1 ? (
        <nav aria-label={t.language} className="mx-auto flex max-w-2xl flex-wrap gap-2 px-4 pb-4">
          {languages.map((l, i) => (
            <a
              key={l}
              href={i === 0 ? base : `${base}/${l}`}
              hrefLang={l}
              lang={l}
              aria-current={l === locale ? "page" : undefined}
              className="rounded-full border px-3 py-1 text-sm"
              style={l === locale ? { backgroundColor: onPrimary, color: primary, borderColor: onPrimary } : { borderColor: onPrimary }}
            >
              {LANGUAGE_NAMES[l]}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  );

  const contact = (
    <section aria-labelledby="info" className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <h2 id="info" className="text-lg font-semibold">{t.info}</h2>
      <div className="flex flex-wrap gap-2">
        {r.phone ? <a href={`tel:+216${r.phone.replace(/^216/, "")}`} className="rounded-lg border bg-white px-4 py-2 text-sm font-medium">{t.call}</a> : null}
        {wa ? <a href={wa} className="rounded-lg border bg-white px-4 py-2 text-sm font-medium">{t.whatsapp}</a> : null}
        {reviewUrl ? <a href={reviewUrl} rel="noopener" className="rounded-lg border bg-white px-4 py-2 text-sm font-medium">{t.review}</a> : null}
        {Object.entries(r.socials ?? {}).filter(([, v]) => v).map(([k, v]) => (
          <a key={k} href={v} rel="noopener" className="rounded-lg border bg-white px-4 py-2 text-sm font-medium capitalize">{k}</a>
        ))}
      </div>
      {r.address ? (
        <p className="text-sm"><span className="font-medium">{t.address}: </span>{[r.address, r.city].filter(Boolean).join(", ")}</p>
      ) : null}
      {Object.keys(hours).length ? (
        <details className="rounded-lg border bg-white p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t.hours}</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {DAYS.map((d) => (
              <div key={d} className="contents">
                <dt>{t.days[d]}</dt>
                <dd dir="ltr" className="text-end">{hours[d]?.length ? hours[d].map((h) => `${h.open}–${h.close}`).join(", ") : t.closed}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
      {online && r.wifiSsid ? (
        <details className="rounded-lg border bg-white p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t.wifi}</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt>{t.network}</dt><dd dir="ltr" className="font-mono">{r.wifiSsid}</dd>
            {r.wifiPassword ? (<><dt>{t.password}</dt><dd dir="ltr" className="font-mono select-all">{r.wifiPassword}</dd></>) : null}
          </dl>
        </details>
      ) : null}
    </section>
  );

  if (!online) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-2xl px-4 py-10 text-center">
          <h2 className="text-xl font-semibold">{t.unavailableTitle}</h2>
          <p className="mt-2 text-stone-700">{t.unavailableText}</p>
        </main>
        {contact}
      </>
    );
  }

  const fileMenu = !features.structured && menu?.menuFileUploadId ? publicFileUrl(menu.menuFileUploadId) : null;
  const visible = categories.filter((c) => c.items.length > 0);
  const allTags = [...new Set(visible.flatMap((c) => c.items.flatMap((i) => i.tags)))];
  const filterTags = allTags.map((k) => ({ key: k, label: t.tags[k as keyof typeof t.tags] ?? k }));
  const timeLabel = (label: string, start?: string | null, end?: string | null) => (start && end ? `${label} (${start}–${end})` : label);

  return (
    <>
      {header}
      {visible.length > 1 && !fileMenu ? (
        <nav aria-label={t.categories} className="sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
          <ul className="mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 py-2">
            {visible.map((c) => (
              <li key={c.id} className="shrink-0">
                <a href={`#c-${c.id}`} data-catnav={`c-${c.id}`} className="block rounded-full px-3 py-1.5 text-sm font-medium" style={{ backgroundColor: `${r.accentColor}26` }}>
                  {tr(c.t, locale, fallback).name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {!fileMenu && features.structured && visible.length > 0 ? (
        <MenuFilter tags={filterTags} labels={{ search: t.search, noResults: t.noResults }} accent={r.accentColor} />
      ) : null}
      <main className="mx-auto max-w-2xl space-y-8 px-4 py-6">
        {fileMenu ? (
          <div className="space-y-3 text-center">
            {menu?.menuFileUploadId && fileMenu ? (
              <a href={fileMenu} className="inline-block rounded-lg px-5 py-3 font-medium" style={{ backgroundColor: primary, color: onPrimary }}>
                {t.openPdf}
              </a>
            ) : null}
          </div>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-stone-600">{t.empty}</p>
        ) : (
          visible.map((c) => {
            const ct = tr(c.t, locale, fallback);
            return (
              <section key={c.id} id={`c-${c.id}`} data-cat aria-labelledby={`h-${c.id}`} className="scroll-mt-16">
                <h2 id={`h-${c.id}`} className="mb-1 text-xl font-bold" style={{ color: primary }}>{ct.name}</h2>
                {ct.description ? <p className="mb-3 text-sm text-stone-600">{ct.description}</p> : null}
                <ul className="divide-y rounded-xl border bg-white">
                  {c.items.map((it) => {
                    const itr = tr(it.t, locale, fallback);
                    const timed = features.timePrices && (it.priceLunchMillimes != null || it.priceDinnerMillimes != null);
                    return (
                      <li key={it.id} data-search={`${itr.name} ${itr.description ?? ""}`.toLowerCase()} data-tags={it.tags.join(" ")} className={`flex gap-3 p-4 [&[hidden]]:hidden`}>
                        {features.photos && it.photoUploadId ? (
                          <img src={publicFileUrl(it.photoUploadId)} alt="" width={80} height={80} loading="lazy" decoding="async" className={`size-20 shrink-0 rounded-lg object-cover ${it.available ? "" : "opacity-50 grayscale"}`} />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-semibold">{itr.name}</h3>
                            {!timed && it.priceMillimes != null ? <span className="shrink-0 font-semibold tabular-nums">{money(it.priceMillimes)}</span> : null}
                          </div>
                          {itr.description ? <p className="mt-0.5 text-sm text-stone-600">{itr.description}</p> : null}
                          {timed ? (
                            <p className="mt-1 flex flex-wrap gap-x-4 text-sm tabular-nums">
                              {it.priceLunchMillimes != null ? <span>{timeLabel(t.lunch, menu?.lunchStart, menu?.lunchEnd)}: <strong>{money(it.priceLunchMillimes)}</strong></span> : null}
                              {it.priceDinnerMillimes != null ? <span>{timeLabel(t.dinner, menu?.dinnerStart, menu?.dinnerEnd)}: <strong>{money(it.priceDinnerMillimes)}</strong></span> : null}
                            </p>
                          ) : null}
                          {it.tags.length || !it.available ? (
                            <p className="mt-2 flex flex-wrap gap-1.5">
                              {!it.available ? <span className="rounded bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-800">{t.unavailable}</span> : null}
                              {it.tags.map((tag) => (
                                <span key={tag} className="rounded px-2 py-0.5 text-xs font-medium text-stone-900" style={{ backgroundColor: `${r.accentColor}33` }}>
                                  {t.tags[tag as keyof typeof t.tags] ?? tag}
                                </span>
                              ))}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
        <p className="text-center text-xs text-stone-600">{t.priceNote}</p>
      </main>
      {contact}
      <footer className="pb-8 text-center text-xs text-stone-600">
        <a href={appUrl()} className="underline-offset-2 hover:underline">{t.poweredBy}</a>
      </footer>
    </>
  );
}
