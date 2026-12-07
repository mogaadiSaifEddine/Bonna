import { menuLocales, type MenuLocale } from "@/i18n/routing";

export type MenuPlan = "basic" | "standard" | "premium";
export type BillingCycle = "monthly" | "yearly";

export type PlanFeatures = {
  /** Client can edit their own menu & profile (otherwise Bonna edits on request). */
  canSelfEdit: boolean;
  /** Structured menu (categories / items). Basic = an uploaded PDF or image menu. */
  structured: boolean;
  /** Languages that may be published. */
  languages: readonly MenuLocale[];
  photos: boolean;
  /** Lunch / dinner prices. */
  timePrices: boolean;
  /** Diners can order from the menu (table tabs, takeaway, staff board). */
  ordering: boolean;
};

export const PLAN_FEATURES: Record<MenuPlan, PlanFeatures> = {
  basic: { canSelfEdit: false, structured: false, languages: ["fr", "ar", "en"], photos: false, timePrices: false, ordering: false },
  standard: { canSelfEdit: true, structured: true, languages: ["fr", "ar", "en"], photos: true, timePrices: false, ordering: false },
  premium: { canSelfEdit: true, structured: true, languages: menuLocales, photos: true, timePrices: true, ordering: true },
};

export const MENU_PLANS = Object.keys(PLAN_FEATURES) as MenuPlan[];

export const canSelfEdit = (plan: MenuPlan | null | undefined) => !!plan && PLAN_FEATURES[plan].canSelfEdit;

/** Languages actually published: the menu's choice limited by the plan (default language first). */
export function publishedLanguages(plan: MenuPlan, chosen: readonly string[], defaultLanguage: string): MenuLocale[] {
  const allowed = new Set<string>(PLAN_FEATURES[plan].languages);
  const list = chosen.filter((l): l is MenuLocale => allowed.has(l));
  const def = allowed.has(defaultLanguage) ? (defaultLanguage as MenuLocale) : list[0] ?? "fr";
  return [def, ...list.filter((l) => l !== def)];
}

export const PERIOD_MONTHS: Record<BillingCycle, number> = { monthly: 1, yearly: 12 };
