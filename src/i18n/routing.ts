import { defineRouting } from "next-intl/routing";

export const locales = ["fr", "ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr";

/** Extra languages available for digital menus only (tourist areas). */
export const menuLocales = ["fr", "ar", "en", "de", "it", "ru"] as const;
export type MenuLocale = (typeof menuLocales)[number];

export const rtlLocales = new Set<string>(["ar"]);
export const dirFor = (locale: string) => (rtlLocales.has(locale) ? "rtl" : "ltr");

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "as-needed",
  localeCookie: { name: "BONNA_LOCALE", maxAge: 60 * 60 * 24 * 365 },
});
