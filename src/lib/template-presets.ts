import type { LinkTemplateData, MenuTemplateData, NfcTemplateData, QrTemplateData } from "./templates";

type L = { fr: string; ar: string; en: string };
const t = (fr: string, ar: string, en: string) => ({ fr: { name: fr }, ar: { name: ar }, en: { name: en } });
const item = (fr: string, ar: string, en: string, dt: number, tags: MenuTemplateData["categories"][number]["items"][number]["tags"] = []) => ({
  t: t(fr, ar, en),
  priceMillimes: dt * 1000,
  tags,
});

export const MENU_PRESETS: { name: L; description: L; data: MenuTemplateData }[] = [
  {
    name: { fr: "Café tunisien", ar: "مقهى تونسي", en: "Tunisian café" },
    description: { fr: "Boissons chaudes, jus frais et pâtisseries.", ar: "مشروبات ساخنة وعصائر طازجة وحلويات.", en: "Hot drinks, fresh juices and pastries." },
    data: {
      categories: [
        { t: t("Boissons chaudes", "مشروبات ساخنة", "Hot drinks"), items: [
          item("Express", "قهوة إكسبريس", "Espresso", 2),
          item("Capucin", "كابوتشينو", "Cappuccino", 3),
          item("Thé à la menthe", "شاي بالنعناع", "Mint tea", 2.5, ["vegan"]),
          item("Thé aux pignons", "شاي بالصنوبر", "Pine-nut tea", 5, ["chef"]),
        ] },
        { t: t("Jus frais", "عصائر طازجة", "Fresh juices"), items: [
          item("Citronnade", "ليموناضة", "Lemonade", 4, ["vegan"]),
          item("Orange pressée", "برتقال معصور", "Fresh orange", 5, ["vegan"]),
        ] },
        { t: t("Pâtisseries", "حلويات", "Pastries"), items: [
          item("Makroudh", "مقروض", "Makroudh", 2.5, ["vegetarian"]),
          item("Baklawa (3 pièces)", "بقلاوة (3 قطع)", "Baklawa (3 pieces)", 6, ["vegetarian"]),
        ] },
      ],
    },
  },
  {
    name: { fr: "Restaurant tunisien", ar: "مطعم تونسي", en: "Tunisian restaurant" },
    description: { fr: "Entrées, plats de la cuisine tunisienne et desserts.", ar: "مقبلات وأطباق تونسية وحلويات.", en: "Starters, Tunisian mains and desserts." },
    data: {
      categories: [
        { t: t("Entrées", "مقبلات", "Starters"), items: [
          item("Salade méchouia", "سلطة مشوية", "Mechouia salad", 7, ["spicy", "vegan"]),
          item("Brik à l'œuf", "بريك بالبيض", "Egg brik", 4, ["chef"]),
          item("Soupe de poisson", "شربة حوت", "Fish soup", 9),
        ] },
        { t: t("Plats", "أطباق رئيسية", "Mains"), items: [
          item("Couscous à l'agneau", "كسكسي بالعلوش", "Lamb couscous", 22, ["chef", "halal"]),
          item("Poisson grillé", "حوت مشوي", "Grilled fish", 28),
          item("Lablabi", "لبلابي", "Lablabi", 6, ["spicy", "vegetarian"]),
          item("Ojja merguez", "عجة بالمرقاز", "Ojja merguez", 14, ["spicy", "halal"]),
        ] },
        { t: t("Desserts", "حلويات", "Desserts"), items: [
          item("Assidat Zgougou", "عصيدة الزقوقو", "Zgougou pudding", 7, ["vegetarian"]),
          item("Salade de fruits", "سلطة فواكه", "Fruit salad", 6, ["vegan"]),
        ] },
      ],
    },
  },
  {
    name: { fr: "Pizzeria & fast-food", ar: "بيتزيريا ووجبات سريعة", en: "Pizzeria & fast food" },
    description: { fr: "Pizzas, sandwichs et boissons fraîches.", ar: "بيتزا وساندويتش ومشروبات باردة.", en: "Pizzas, sandwiches and cold drinks." },
    data: {
      categories: [
        { t: t("Pizzas", "بيتزا", "Pizzas"), items: [
          item("Margherita", "مارغريتا", "Margherita", 12, ["vegetarian"]),
          item("Quatre fromages", "أربعة أجبان", "Four cheese", 16, ["vegetarian"]),
          item("Pizza thon", "بيتزا تن", "Tuna pizza", 15),
        ] },
        { t: t("Sandwichs", "ساندويتش", "Sandwiches"), items: [
          item("Sandwich tunisien", "ساندويتش تونسي", "Tunisian sandwich", 5, ["spicy"]),
          item("Chawarma poulet", "شاورما دجاج", "Chicken shawarma", 9, ["halal"]),
        ] },
        { t: t("Boissons", "مشروبات", "Drinks"), items: [
          item("Boisson gazeuse", "مشروب غازي", "Soft drink", 2.5),
          item("Eau minérale", "ماء معدني", "Mineral water", 1.5, ["vegan"]),
        ] },
      ],
    },
  },
];

const qr = (fr: string, ar: string, en: string, fg: string, bg: string, style: QrTemplateData["style"], o: Partial<QrTemplateData> = {}) => ({
  name: { fr, ar, en },
  data: { fg, bg, style, logo: false, sizeMm: 50, bleedMm: 3, marks: true, ...o } satisfies QrTemplateData,
});

export const QR_PRESETS: { name: L; data: QrTemplateData }[] = [
  qr("Classique noir & blanc", "كلاسيكي أسود وأبيض", "Classic black & white", "#000000", "#ffffff", "square"),
  qr("Bleu Sidi Bou Saïd", "أزرق سيدي بوسعيد", "Sidi Bou Said blue", "#1d3a8a", "#ffffff", "rounded", { logo: true, sizeMm: 60 }),
  qr("Encre sur crème", "حبر على كريم", "Ink on cream", "#1f2937", "#fdf6e3", "square"),
  qr("Points modernes", "نقاط عصرية", "Modern dots", "#0f172a", "#ffffff", "dots", { logo: true }),
  qr("Terre cuite", "طين مشوي", "Terracotta", "#9a3412", "#fff7ed", "rounded"),
  qr("Menthe & forêt", "نعناع وغابة", "Mint & forest", "#14532d", "#f0fdf4", "dots"),
  qr("Grenade", "رمان", "Pomegranate", "#7f1d1d", "#fffbeb", "rounded", { logo: true }),
  qr("Petit autocollant 30 mm", "ملصق صغير 30 مم", "Small 30 mm sticker", "#000000", "#ffffff", "square", { sizeMm: 30, bleedMm: 2, marks: false }),
  qr("Chevalet de table 100 mm", "حامل طاولة 100 مم", "Table tent 100 mm", "#0f172a", "#ffffff", "rounded", { logo: true, sizeMm: 100 }),
  qr("Vitrine A6 (105 mm)", "واجهة A6 (105 مم)", "Window A6 (105 mm)", "#111827", "#ffffff", "square", { sizeMm: 105, bleedMm: 3 }),
];

const link = (kind: LinkTemplateData["kind"], fr: string, ar: string, en: string, labelFr: string, labelAr: string, labelEn: string) => ({
  name: { fr, ar, en },
  description: { fr: labelFr, ar: labelAr, en: labelEn } as L,
  data: { kind, label: { fr: labelFr, ar: labelAr, en: labelEn } } satisfies LinkTemplateData,
});

export const LINK_PRESETS: { name: L; description: L; data: LinkTemplateData }[] = [
  link("menu", "Menu à la table", "القائمة على الطاولة", "Table menu", "Menu - table", "القائمة - الطاولة", "Menu - table"),
  link("review", "Avis Google", "تقييم غوغل", "Google review", "Avis Google", "تقييم غوغل", "Google review"),
  link("wifi", "Wi-Fi clients", "واي فاي الزبائن", "Guest Wi-Fi", "Wi-Fi clients", "واي فاي الزبائن", "Guest Wi-Fi"),
  link("instagram", "Instagram", "إنستغرام", "Instagram", "Suivez-nous sur Instagram", "تابعونا على إنستغرام", "Follow us on Instagram"),
  link("facebook", "Facebook", "فيسبوك", "Facebook", "Notre page Facebook", "صفحتنا على فيسبوك", "Our Facebook page"),
  link("tiktok", "TikTok", "تيك توك", "TikTok", "Notre TikTok", "تيك توك الخاص بنا", "Our TikTok"),
  link("url", "Page personnalisée (promo, réservation)", "صفحة مخصصة (عرض، حجز)", "Custom page (promo, booking)", "Promotion en cours", "العرض الحالي", "Current promotion"),
];

const nfc = (kind: NfcTemplateData["kind"], chip: NfcTemplateData["chip"], form: NfcTemplateData["form"], lock: boolean, fr: string, ar: string, en: string, cfr: string, car: string, cen: string) => ({
  name: { fr, ar, en },
  description: { fr: cfr, ar: car, en: cen } as L,
  data: { kind, chip, form, lock, cta: { fr: cfr, ar: car, en: cen } } satisfies NfcTemplateData,
});

export const NFC_PRESETS: { name: L; description: L; data: NfcTemplateData }[] = [
  nfc("menu", "NTAG213", "sticker", true, "Autocollant menu de table", "ملصق قائمة الطاولة", "Table menu sticker", "Approchez votre téléphone pour voir le menu", "قرّب هاتفك لعرض القائمة", "Tap your phone to see the menu"),
  nfc("review", "NTAG213", "card", true, "Carte avis Google", "بطاقة تقييم غوغل", "Google review card", "Un avis nous aide beaucoup : approchez votre téléphone", "تقييمك يساعدنا: قرّب هاتفك", "A review helps us: tap your phone"),
  nfc("wifi", "NTAG215", "tent", true, "Chevalet Wi-Fi", "حامل واي فاي", "Wi-Fi table tent", "Wi-Fi gratuit : approchez votre téléphone", "واي فاي مجاني: قرّب هاتفك", "Free Wi-Fi: tap your phone"),
  nfc("instagram", "NTAG213", "keyfob", false, "Porte-clés réseaux sociaux", "ميدالية شبكات اجتماعية", "Social keyfob", "Retrouvez-nous sur Instagram", "تابعونا على إنستغرام", "Find us on Instagram"),
  nfc("url", "NTAG216", "card", true, "Carte promo (lien long)", "بطاقة عرض (رابط طويل)", "Promo card (long link)", "Offre du moment : approchez votre téléphone", "عرض اليوم: قرّب هاتفك", "Today's offer: tap your phone"),
];
