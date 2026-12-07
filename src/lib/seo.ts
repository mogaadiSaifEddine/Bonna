import type { Metadata } from "next";
import { appUrl } from "@/lib/env";
import { defaultLocale, locales, type Locale } from "@/i18n/routing";

/** Path of a site page in one locale (default locale has no prefix). */
export const localePath = (path: string, locale: string) => {
  const p = path === "/" ? "" : path;
  return locale === defaultLocale ? p || "/" : `/${locale}${p}`;
};

export const absoluteUrl = (path: string) => `${appUrl()}${path}`;

export const DEFAULT_OG_IMAGE = "/opengraph-image";
const OG_LOCALE: Record<Locale, string> = { fr: "fr_TN", ar: "ar_TN", en: "en_US" };

/** Canonical + hreflang alternates for a localized site page. */
export function pageAlternates(path: string, locale: string): Metadata["alternates"] {
  return {
    canonical: localePath(path, locale),
    languages: {
      ...Object.fromEntries(locales.map((l) => [l, localePath(path, l)])),
      "x-default": localePath(path, defaultLocale),
    },
  };
}

/** Title, description, alternates, Open Graph and Twitter in one go. */
export function pageMetadata(opts: {
  path: string;
  locale: string;
  title?: string;
  description?: string;
  image?: string;
}): Metadata {
  const { path, locale, title, description, image } = opts;
  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    alternates: pageAlternates(path, locale),
    openGraph: {
      type: "website",
      siteName: "Bonna",
      url: localePath(path, locale),
      locale: OG_LOCALE[locale as Locale] ?? "fr_TN",
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      images: [image ?? DEFAULT_OG_IMAGE],
    },
    twitter: { card: "summary_large_image", ...(title ? { title } : {}), ...(description ? { description } : {}) },
  };
}

/** Serializes JSON-LD safely for an inline script tag. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
