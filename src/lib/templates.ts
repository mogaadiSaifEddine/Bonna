import { z } from "zod";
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
  logo: z.boolean(),
  sizeMm: z.number().min(15).max(300),
  bleedMm: z.number().min(0).max(10),
  marks: z.boolean(),
});
export type QrTemplateData = z.infer<typeof qrTemplateData>;

/** Name in the viewer's language, falling back to French, then anything. */
export const templateName = (n: Record<string, string>, locale: string) => n[locale] || n.fr || Object.values(n)[0] || "—";
