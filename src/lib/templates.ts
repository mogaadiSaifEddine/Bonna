import { z } from "zod";
import { LINK_KINDS, QR_STYLES } from "./links";
import { menuThemeSchema } from "./menu-theme";
import { MENU_TAGS } from "./menu-tags";

const locales = ["fr", "ar", "en", "de", "it", "ru"] as const;
export const nameSchema = z.partialRecord(z.enum(locales), z.string().trim().max(120));
const tr = z.partialRecord(z.enum(locales), z.object({ name: z.string().trim().max(120), description: z.string().trim().max(500).nullable().optional() }));

export const menuTemplateData = z.object({
  categories: z
    .array(
      z.object({
        t: tr,
        items: z
          .array(z.object({ t: tr, priceMillimes: z.number().int().min(0).max(100_000_000).nullable(), tags: z.array(z.enum(MENU_TAGS)).default([]) }))
          .max(60),
      }),
    )
    .max(30),
});
export type MenuTemplateData = z.infer<typeof menuTemplateData>;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const qrTemplateData = z.object({
  fg: hex,
  bg: hex,
  style: z.enum(QR_STYLES).default("square"),
  logo: z.boolean(),
  sizeMm: z.number().min(15).max(300),
  bleedMm: z.number().min(0).max(10),
  marks: z.boolean(),
});
export type QrTemplateData = z.infer<typeof qrTemplateData>;

/** Name in the viewer's language, falling back to French, then anything. */
export const templateName = (n: Record<string, string>, locale: string) => n[locale] || n.fr || Object.values(n)[0] || "—";

/** Link template: pre-fills a new short link (what it points to + how it is labelled). */
export const linkTemplateData = z.object({
  kind: z.enum(LINK_KINDS),
  /** Locale → label, shown in the back-office list. */
  label: nameSchema,
});
export type LinkTemplateData = z.infer<typeof linkTemplateData>;

export const NFC_CHIPS = ["NTAG213", "NTAG215", "NTAG216"] as const;
export const NFC_FORMS = ["sticker", "card", "keyfob", "tent"] as const;
/** NFC tag template: which chip / support to order and how to write it. */
export const nfcTemplateData = z.object({
  chip: z.enum(NFC_CHIPS),
  form: z.enum(NFC_FORMS),
  /** Write-protect after writing so nobody can overwrite the tag. */
  lock: z.boolean(),
  /** Short call to action to print next to the tag. */
  cta: nameSchema,
  kind: z.enum(LINK_KINDS),
});
export type NfcTemplateData = z.infer<typeof nfcTemplateData>;

/** Menu design template: brand colours + the whole theme. */
export const themeTemplateData = z.object({ primary: hex, accent: hex, theme: menuThemeSchema });
export type ThemeTemplateData = z.infer<typeof themeTemplateData>;
