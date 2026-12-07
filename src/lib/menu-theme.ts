/** Public-menu design settings (pure: shared by the server renderer and the live editor). */
import { z } from "zod";
import { contrastRatio } from "./links";
import { readableOn } from "./menu-i18n";

export const MENU_FONTS = {
  "dm-sans": { label: "DM Sans", family: "'DM Sans Variable'", kind: "sans" },
  inter: { label: "Inter", family: "'Inter Variable'", kind: "sans" },
  outfit: { label: "Outfit", family: "'Outfit Variable'", kind: "sans" },
  sora: { label: "Sora", family: "'Sora Variable'", kind: "sans" },
  "space-grotesk": { label: "Space Grotesk", family: "'Space Grotesk Variable'", kind: "sans" },
  "playfair-display": { label: "Playfair Display", family: "'Playfair Display Variable'", kind: "serif" },
  lora: { label: "Lora", family: "'Lora Variable'", kind: "serif" },
  cairo: { label: "Cairo", family: "'Cairo Variable'", kind: "arabic" },
  "noto-naskh-arabic": { label: "Noto Naskh", family: "'Noto Naskh Arabic Variable'", kind: "arabic" },
} as const;
export type MenuFont = keyof typeof MENU_FONTS;
const FONT_KEYS = Object.keys(MENU_FONTS) as [MenuFont, ...MenuFont[]];

export const LAYOUTS = ["list", "cards", "grid", "compact"] as const;
export const RADII = ["none", "soft", "round"] as const;
export const HEADERS = ["banner", "centered", "minimal"] as const;
export const CATNAVS = ["pills", "underline"] as const;
export const IMAGE_SHAPES = ["rounded", "circle", "square", "large"] as const;
export const PRICE_STYLES = ["plain", "badge", "leader"] as const;
export const DENSITIES = ["comfortable", "compact"] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const loc = z.partialRecord(z.enum(["fr", "ar", "en", "de", "it", "ru"]), z.string().trim().max(160));

export const menuThemeSchema = z.object({
  headingFont: z.enum(FONT_KEYS).default("sora"),
  bodyFont: z.enum(FONT_KEYS).default("dm-sans"),
  background: hex.default("#fafaf9"),
  surface: hex.default("#ffffff"),
  text: hex.default("#1c1917"),
  layout: z.enum(LAYOUTS).default("list"),
  radius: z.enum(RADII).default("soft"),
  header: z.enum(HEADERS).default("banner"),
  catNav: z.enum(CATNAVS).default("pills"),
  imageShape: z.enum(IMAGE_SHAPES).default("rounded"),
  priceStyle: z.enum(PRICE_STYLES).default("plain"),
  density: z.enum(DENSITIES).default("comfortable"),
  /** Optional announcement shown above the menu (promo, closing day…). */
  announcement: loc.default({}),
});
export type MenuTheme = z.infer<typeof menuThemeSchema>;

export const DEFAULT_THEME: MenuTheme = menuThemeSchema.parse({});

/** Stored value → complete theme (unknown / missing fields fall back to defaults). */
export function resolveTheme(stored: unknown): MenuTheme {
  const p = menuThemeSchema.safeParse(stored ?? {});
  return p.success ? p.data : DEFAULT_THEME;
}

/** Readable text must keep 4.5:1 on the page and on cards, and the header text on the primary colour. */
export function themeContrastIssues(t: MenuTheme, primary: string): string[] {
  const out: string[] = [];
  if (contrastRatio(t.text, t.background) < 4.5) out.push("text_background");
  if (contrastRatio(t.text, t.surface) < 4.5) out.push("text_surface");
  if (contrastRatio(primary, t.background) < 3) out.push("primary_background");
  return out;
}

const RADIUS_PX = { none: "0px", soft: "12px", round: "22px" } as const;

/** CSS variables + data attributes the public page (and the live preview) apply. */
export function themeProps(t: MenuTheme, primary: string, accent: string) {
  const font = (k: MenuFont) => `${MENU_FONTS[k].family}, 'Cairo Variable', system-ui, sans-serif`;
  return {
    vars: {
      "--m-bg": t.background,
      "--m-surface": t.surface,
      "--m-text": t.text,
      "--m-primary": primary,
      "--m-accent": accent,
      "--m-on-primary": readableOn(primary),
      "--m-on-accent": readableOn(accent),
      "--m-radius": RADIUS_PX[t.radius],
      "--m-font-heading": font(t.headingFont),
      "--m-font-body": font(t.bodyFont),
    } as Record<string, string>,
    attrs: {
      "data-m-layout": t.layout,
      "data-m-header": t.header,
      "data-m-catnav": t.catNav,
      "data-m-image": t.imageShape,
      "data-m-price": t.priceStyle,
      "data-m-density": t.density,
    } as Record<string, string>,
  };
}
