/** Default values for the `settings` table (editable by admin). */
export const SETTINGS_DEFAULTS = {
  deposit_percent: 40,
  extra_revision_fee_millimes: 15000,
  bank_transfer: {
    bankName: "Banque (à configurer)",
    holder: "Bonna SARL",
    rib: "00 000 0000000000000 00",
  },
  d17_phone: "00000000",
  whatsapp_number: "21696554298",
  menu_plans: {
    basic: { monthly: 15000, yearly: 150000 },
    standard: { monthly: 30000, yearly: 300000 },
    premium: { monthly: 50000, yearly: 500000 },
  },
} as const;

export type SettingsKey = keyof typeof SETTINGS_DEFAULTS;
export type SettingsShape = { -readonly [K in SettingsKey]: (typeof SETTINGS_DEFAULTS)[K] };
