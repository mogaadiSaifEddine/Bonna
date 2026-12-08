/** The 14 allergens EU regulation 1169/2011 requires menus to declare, in the regulation's order. */
export const MENU_ALLERGENS = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type MenuAllergen = (typeof MENU_ALLERGENS)[number];

/** Short symbol shown next to the label on the public menu (kept tiny and theme-neutral). */
export const ALLERGEN_ICONS: Record<MenuAllergen, string> = {
  gluten: "🌾",
  crustaceans: "🦐",
  eggs: "🥚",
  fish: "🐟",
  peanuts: "🥜",
  soy: "🫘",
  milk: "🥛",
  nuts: "🌰",
  celery: "🥬",
  mustard: "🟡",
  sesame: "⚪",
  sulphites: "🍷",
  lupin: "🌼",
  molluscs: "🦪",
};

const SET = new Set<string>(MENU_ALLERGENS);

/** Known allergens only, deduplicated, in the canonical order. */
export function normalizeAllergens(list: readonly string[]): MenuAllergen[] {
  const seen = new Set(list.filter((a) => SET.has(a)));
  return MENU_ALLERGENS.filter((a) => seen.has(a));
}
