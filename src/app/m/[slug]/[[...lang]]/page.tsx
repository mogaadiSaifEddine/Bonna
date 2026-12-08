/* eslint-disable @next/next/no-img-element -- images are already optimized WebP served from /api/files */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { OpeningHours } from "@/db/schema";
import { appUrl } from "@/lib/env";
import { lt } from "@/lib/i18n-text";
import { LANGUAGE_NAMES, MENU_DICT, MENU_OPTIONS_DICT } from "@/lib/menu-i18n";
import { ALLERGEN_ICONS, normalizeAllergens } from "@/lib/menu-allergens";
import { canBeOrdered, fromPrice, hasVariablePrice, localizeGroups, type PublicOptionGroup } from "@/lib/menu-options";
import { suggestionsFor } from "@/lib/menu-suggestions";
import { PLAN_FEATURES, publishedLanguages, showFileMenu } from "@/lib/menu-plans";
import { resolveTheme, themeProps } from "@/lib/menu-theme";
import { money } from "@/lib/money";
import { publicFileUrl } from "@/lib/storage";
import { waLink } from "@/lib/whatsapp";
import type { MenuLocale } from "@/i18n/routing";
import { JsonLd } from "@/components/seo/json-ld";
import { MenuFilter } from "./menu-filter";
import { AddDishButton, MyOrders, OrderBar } from "@/components/ordering/ordering-ui";
import { OrderingProvider, type Suggestions } from "@/components/ordering/ordering-context";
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
  const { restaurant: r, menu, plan, online, categories, languages, locale, specials, gallery } = await load(params);
  const t = MENU_DICT[locale];
  const to = MENU_OPTIONS_DICT[locale];
  const features = PLAN_FEATURES[plan];
  const fallback = languages[0];
  const theme = resolveTheme(r.menuTheme);
  const { vars, attrs } = themeProps(theme, r.primaryColor, r.accentColor);
  const announcement = lt(theme.announcement, locale);
  const base = `/m/${r.slug}`;
  const hours = (r.openingHours ?? {}) as OpeningHours;
  const reviewUrl = r.googlePlaceId ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(r.googlePlaceId)}` : null;
  const wa = r.whatsapp ? waLink("", r.whatsapp) : null;

  const orderingOn = features.ordering && online;
  const windows = { lunch: { start: menu?.lunchStart, end: menu?.lunchEnd }, dinner: { start: menu?.dinnerStart, end: menu?.dinnerEnd } };

  // Options resolved to this language once; reused for prices, the selection sheet and suggestions.
  const optionGroups = new Map<string, PublicOptionGroup[]>(categories.flatMap((c) => c.items.map((i) => [i.id, localizeGroups(i.optionGroups, locale)] as const)));
  const groupsOf = (id: string) => optionGroups.get(id) ?? [];
  const pricesOf = (i: { priceMillimes: number | null; priceLunchMillimes: number | null; priceDinnerMillimes: number | null }) => ({ regular: i.priceMillimes, lunch: i.priceLunchMillimes, dinner: i.priceDinnerMillimes });
  const suggestions: Suggestions = { map: {}, items: {} };
  if (orderingOn) {
    const all = categories.flatMap((c) => c.items.map((i) => ({ ...i, catSuggest: c.suggestDefault })));
    const orderable = new Set(all.filter((i) => i.available && (i.priceMillimes ?? i.priceLunchMillimes ?? i.priceDinnerMillimes) != null && canBeOrdered(groupsOf(i.id))).map((i) => i.id));
    const defaultItems = all.filter((i) => i.catSuggest);
    for (const i of all) {
      const ids = suggestionsFor(i, { orderable, defaultItems });
      if (ids.length === 0) continue;
      suggestions.map[i.id] = ids;
      for (const id of ids) {
        const target = all.find((x) => x.id === id)!;
        suggestions.items[id] ??= { menuItemId: id, name: tr(target.t, locale, fallback).name, prices: pricesOf(target), optionGroups: groupsOf(id) };
      }
    }
  }
  const withOrdering = (node: React.ReactNode) =>
    orderingOn ? (
      <OrderingProvider slug={r.slug} timePrices={features.timePrices} windows={windows} suggestions={suggestions}>
        {node}
      </OrderingProvider>
    ) : (
      node
    );

  const header = (
    <header className="m-header">
      {r.coverUploadId && online ? (
        <img src={publicFileUrl(r.coverUploadId)} alt="" width={1600} height={600} fetchPriority="high" className="m-cover h-40 w-full object-cover sm:h-56" />
      ) : null}
      <div className="m-head mx-auto flex max-w-2xl items-center gap-4 px-4 py-5">
        {r.logoUploadId ? (
          <img src={publicFileUrl(r.logoUploadId)} alt={r.name} width={64} height={64} className="size-16 shrink-0 rounded-full bg-white object-cover" />
        ) : null}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{r.name}</h1>
          {lt(r.tagline, locale) ? <p className="text-sm opacity-90">{lt(r.tagline, locale)}</p> : null}
        </div>
      </div>
      {languages.length > 1 ? (
        <nav aria-label={t.language} className="m-langs mx-auto flex max-w-2xl flex-wrap gap-2 px-4 pb-4">
          {languages.map((l, i) => (
            <a
              key={l}
              href={i === 0 ? base : `${base}/${l}`}
              hrefLang={l}
              lang={l}
              aria-current={l === locale ? "page" : undefined}
              className="m-lang px-3 py-1 text-sm"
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
        {r.phone ? <a href={`tel:+216${r.phone.replace(/^216/, "")}`} className="m-btn px-4 py-2 text-sm font-medium">{t.call}</a> : null}
        {wa ? <a href={wa} className="m-btn px-4 py-2 text-sm font-medium">{t.whatsapp}</a> : null}
        {reviewUrl ? <a href={reviewUrl} rel="noopener" className="m-btn px-4 py-2 text-sm font-medium">{t.review}</a> : null}
        {Object.entries(r.socials ?? {}).filter(([, v]) => v).map(([k, v]) => (
          <a key={k} href={v} rel="noopener" className="m-btn px-4 py-2 text-sm font-medium capitalize">{k}</a>
        ))}
      </div>
      {r.address ? (
        <p className="text-sm"><span className="font-medium">{t.address}: </span>{[r.address, r.city].filter(Boolean).join(", ")}</p>
      ) : null}
      {Object.keys(hours).length ? (
        <details className="m-card p-3 text-sm">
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
        <details className="m-card p-3 text-sm">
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
      <Root vars={vars} attrs={attrs}>
        {header}
        <main className="mx-auto max-w-2xl px-4 py-10 text-center">
          <h2 className="text-xl font-semibold">{t.unavailableTitle}</h2>
          <p className="m-muted mt-2">{t.unavailableText}</p>
        </main>
        {contact}
      </Root>
    );
  }

  const visible = categories.filter((c) => c.items.length > 0);
  const fileMenu = menu?.menuFileUploadId && showFileMenu({ structured: features.structured, hasFile: true, structuredItems: visible.length })
    ? publicFileUrl(menu.menuFileUploadId)
    : null;
  const allTags = [...new Set(visible.flatMap((c) => c.items.flatMap((i) => i.tags)))];
  const usedAllergens = normalizeAllergens(visible.flatMap((c) => c.items.flatMap((i) => i.allergens)));
  const filterTags = allTags.map((k) => ({ key: k, label: t.tags[k as keyof typeof t.tags] ?? k }));
  const aboutText = lt(r.about?.text, locale);
  const specialsBlock = specials.length > 0 && !fileMenu ? (
    <section aria-labelledby="specials" data-specials className="mx-auto max-w-2xl px-4 pt-6">
      <h2 id="specials" className="m-heading mb-3 text-xl font-bold">{t.specials}</h2>
      <ul className="m-items">
        {specials.map((sp) => {
          const nm = tr(Object.fromEntries(Object.entries(sp.name).map(([k, v]) => [k, { name: v ?? "", description: sp.description?.[k] ?? null }])), locale, fallback);
          return (
            <li key={sp.id} data-days={sp.days.join(" ")} className="m-item">
              {features.photos && sp.photoUploadId ? <img src={publicFileUrl(sp.photoUploadId)} alt="" width={80} height={80} loading="lazy" decoding="async" className="m-photo" /> : null}
              <div className="m-body">
                <div className="m-row">
                  <h3>{nm.name}</h3>
                  <span className="m-lead" aria-hidden />
                  {sp.priceMillimes != null ? <span className="m-price">{money(sp.priceMillimes)}</span> : null}
                </div>
                {nm.description ? <p className="m-muted mt-0.5 text-sm">{nm.description}</p> : null}
                {sp.days.length > 0 ? <p className="m-muted mt-1 text-xs">{sp.days.map((d) => t.days[d as keyof typeof t.days]).join(" · ")}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){var d=new Intl.DateTimeFormat("en-US",{weekday:"short",timeZone:"Africa/Tunis"}).format(new Date()).slice(0,3).toLowerCase();var s=document.currentScript.parentNode,n=0;s.querySelectorAll("li[data-days]").forEach(function(li){var a=li.getAttribute("data-days");if(a&&a.split(" ").indexOf(d)<0)li.hidden=true;else n++});if(!n)s.hidden=true})();`,
        }}
      />
    </section>
  ) : null;
  const aboutBlock = aboutText || r.about?.imageUploadId ? (
    <section aria-labelledby="about" className="mx-auto max-w-2xl space-y-3 px-4 py-6">
      <h2 id="about" className="m-heading text-xl font-bold">{t.about}</h2>
      {r.about?.imageUploadId ? <img src={publicFileUrl(r.about.imageUploadId)} alt="" width={1200} height={675} loading="lazy" decoding="async" className="aspect-video w-full object-cover" style={{ borderRadius: "var(--m-radius)" }} /> : null}
      {aboutText ? <p className="whitespace-pre-line leading-relaxed">{aboutText}</p> : null}
    </section>
  ) : null;
  const galleryBlock = gallery.length > 0 ? (
    <section aria-labelledby="gallery" className="mx-auto max-w-2xl space-y-3 px-4 py-6">
      <h2 id="gallery" className="m-heading text-xl font-bold">{t.gallery}</h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {gallery.map((g, i) => (
          <li key={g.id} className={i === 0 && gallery.length > 2 ? "col-span-2 sm:col-span-3" : ""}>
            <a href={publicFileUrl(g.uploadId)} className="block overflow-hidden" style={{ borderRadius: "calc(var(--m-radius) * 0.7)" }}>
              <img src={publicFileUrl(g.uploadId)} alt={`${r.name} ${i + 1}`} width={800} height={600} loading="lazy" decoding="async" className={`w-full object-cover ${i === 0 && gallery.length > 2 ? "aspect-[16/9]" : "aspect-[4/3]"}`} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  ) : null;
  const timeLabel = (label: string, start?: string | null, end?: string | null) => (start && end ? `${label} (${start}–${end})` : label);

  const dayIds = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const ld = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: r.name,
    url: appUrl() + (locale === languages[0] ? base : `${base}/${locale}`),
    description: lt(r.tagline, locale) || undefined,
    image: [r.coverUploadId, r.logoUploadId].filter(Boolean).map((id) => appUrl() + publicFileUrl(id as string)),
    telephone: r.phone || undefined,
    address: r.address || r.city ? { "@type": "PostalAddress", streetAddress: r.address || undefined, addressLocality: r.city || undefined, addressCountry: "TN" } : undefined,
    hasMenu: appUrl() + base,
    inLanguage: languages,
    openingHoursSpecification: DAYS.flatMap((d, i) => (hours[d] ?? []).map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: dayIds[i], opens: h.open, closes: h.close }))),
  };

  return (
    <Root vars={vars} attrs={attrs}>
      <JsonLd data={ld} />
      {withOrdering(<>
      {header}
      {orderingOn ? <MyOrders slug={r.slug} labels={t.ordering} /> : null}
      <p role="note" hidden={!announcement} className="m-announce px-4 py-2 text-center text-sm font-medium">{announcement}</p>
      {visible.length > 1 && !fileMenu ? (
        <nav aria-label={t.categories} className="m-nav sticky top-0 z-10 backdrop-blur">
          <ul className="mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 py-2">
            {visible.map((c) => (
              <li key={c.id} className="shrink-0">
                <a href={`#c-${c.id}`} data-catnav={`c-${c.id}`} className="m-cat flex min-h-11 items-center px-3 py-2 text-sm font-medium">
                  {tr(c.t, locale, fallback).name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {specialsBlock}
      {!fileMenu && features.structured && visible.length > 0 ? (
        <MenuFilter tags={filterTags} labels={{ search: t.search, noResults: t.noResults }} accent={r.accentColor} />
      ) : null}
      <main className="mx-auto max-w-2xl space-y-8 px-4 py-6">
        {fileMenu ? (
          <div className="space-y-3 text-center">
            {menu?.menuFileUploadId && fileMenu ? (
              <a href={fileMenu} className="inline-block rounded-lg px-5 py-3 font-medium" style={{ backgroundColor: "var(--m-primary)", color: "var(--m-on-primary)" }}>
                {t.openPdf}
              </a>
            ) : null}
          </div>
        ) : visible.length === 0 ? (
          <p className="m-muted py-10 text-center">{t.empty}</p>
        ) : (
          visible.map((c) => {
            const ct = tr(c.t, locale, fallback);
            return (
              <section key={c.id} id={`c-${c.id}`} data-cat aria-labelledby={`h-${c.id}`} className="scroll-mt-16">
                <h2 id={`h-${c.id}`} className="m-heading mb-1 text-xl font-bold">{ct.name}</h2>
                {ct.description ? <p className="m-muted mb-3 text-sm">{ct.description}</p> : null}
                <ul className="m-items">
                  {c.items.map((it) => {
                    const itr = tr(it.t, locale, fallback);
                    const timed = features.timePrices && (it.priceLunchMillimes != null || it.priceDinnerMillimes != null);
                    const groups = groupsOf(it.id);
                    // With options the lowest possible price is shown, prefixed "from" when choices can raise it.
                    const variable = hasVariablePrice(groups);
                    const priceText = (p: number) => (variable ? to.from.replace("{price}", money(fromPrice(p, groups))) : money(fromPrice(p, groups)));
                    const allergens = normalizeAllergens(it.allergens);
                    return (
                      <li key={it.id} data-search={`${itr.name} ${itr.description ?? ""}`.toLowerCase()} data-tags={it.tags.join(" ")} className="m-item">
                        {features.photos && it.photoUploadId ? (
                          <img src={publicFileUrl(it.photoUploadId)} alt="" width={80} height={80} loading="lazy" decoding="async" className={`m-photo ${it.available ? "" : "opacity-50 grayscale"}`} />
                        ) : null}
                        <div className="m-body">
                          <div className="m-row">
                            <h3>{itr.name}</h3>
                            <span className="m-lead" aria-hidden />
                            {!timed && it.priceMillimes != null ? <span className="m-price">{priceText(it.priceMillimes)}</span> : null}
                          </div>
                          {itr.description ? <p className="m-muted mt-0.5 text-sm">{itr.description}</p> : null}
                          {groups.length > 0 ? (
                            <div className="m-opts mt-1 space-y-0.5 text-xs">
                              {groups.map((g) => (
                                <p key={g.id} className="m-muted">
                                  <span className="font-medium">{g.name}: </span>
                                  {g.options.map((o, oi) => (
                                    <span key={o.id} className={o.available ? undefined : "line-through"}>
                                      {oi > 0 ? " · " : ""}
                                      {o.name}
                                      {o.priceDeltaMillimes > 0 ? <> (+{money(o.priceDeltaMillimes)})</> : null}
                                    </span>
                                  ))}
                                </p>
                              ))}
                            </div>
                          ) : null}
                          {orderingOn ? (
                            <div className="mt-2 flex justify-end">
                              <AddDishButton menuItemId={it.id} name={itr.name} prices={pricesOf(it)} available={it.available && canBeOrdered(groups)} labels={t.ordering} optionGroups={groups} optLabels={to} />
                            </div>
                          ) : null}
                          {timed ? (
                            <p className="mt-1 flex flex-wrap gap-x-4 text-sm tabular-nums">
                              {it.priceLunchMillimes != null ? <span>{timeLabel(t.lunch, menu?.lunchStart, menu?.lunchEnd)}: <strong>{priceText(it.priceLunchMillimes)}</strong></span> : null}
                              {it.priceDinnerMillimes != null ? <span>{timeLabel(t.dinner, menu?.dinnerStart, menu?.dinnerEnd)}: <strong>{priceText(it.priceDinnerMillimes)}</strong></span> : null}
                            </p>
                          ) : null}
                          {it.tags.length || !it.available ? (
                            <p className="mt-2 flex flex-wrap gap-1.5">
                              {!it.available ? <span className="m-tag" style={{ background: "var(--m-line)" }}>{t.unavailable}</span> : null}
                              {it.tags.map((tag) => (
                                <span key={tag} className="m-tag">
                                  {t.tags[tag as keyof typeof t.tags] ?? tag}
                                </span>
                              ))}
                            </p>
                          ) : null}
                          {allergens.length > 0 ? (
                            <p className="m-allergens m-muted mt-1.5 text-xs">
                              <span className="font-medium">{to.allergens}: </span>
                              {allergens.map((a, ai) => (
                                <span key={a} className="whitespace-nowrap">
                                  {ai > 0 ? ", " : ""}
                                  <span aria-hidden>{ALLERGEN_ICONS[a]} </span>
                                  {to.allergenNames[a]}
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
        {usedAllergens.length > 0 && !fileMenu ? (
          <details className="m-card p-3 text-sm">
            <summary className="cursor-pointer font-medium">{to.allergenLegend}</summary>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              {usedAllergens.map((a) => (
                <li key={a}><span aria-hidden>{ALLERGEN_ICONS[a]} </span>{to.allergenNames[a]}</li>
              ))}
            </ul>
            <p className="m-muted mt-2 text-xs">{to.allergenNote}</p>
          </details>
        ) : null}
        <p className="m-muted text-center text-xs">{t.priceNote}</p>
      </main>
      {aboutBlock}
      {galleryBlock}
      {contact}
      <footer className="m-muted pb-8 text-center text-xs">
        <a href={appUrl()} className="underline-offset-2 hover:underline">{t.poweredBy}</a>
      </footer>
      {orderingOn ? <OrderBar labels={t.ordering} locale={locale} optLabels={to} /> : null}
      </>)}
    </Root>
  );
}

/**
 * Themed wrapper. The tiny script lets the design editor (same origin) preview unsaved changes
 * by posting CSS variables / data attributes; it ignores everything else.
 */
function Root({ vars, attrs, children }: { vars: Record<string, string>; attrs: Record<string, string>; children: React.ReactNode }) {
  return (
    <div id="menu-root" style={vars as React.CSSProperties} {...attrs}>
      {children}
      <script
        dangerouslySetInnerHTML={{
          __html: `addEventListener("message",function(e){if(e.origin!==location.origin)return;var d=e.data;if(!d||d.type!=="bonna-theme")return;var r=document.getElementById("menu-root");if(!r)return;for(var k in d.vars)if(/^--m-[a-z-]+$/.test(k))r.style.setProperty(k,String(d.vars[k]));for(var a in d.attrs)if(/^data-m-[a-z]+$/.test(a))r.setAttribute(a,String(d.attrs[a]));var n=document.querySelector(".m-announce");if(n&&typeof d.announcement==="string"){n.textContent=d.announcement;n.hidden=!d.announcement}});`,
        }}
      />
    </div>
  );
}
