import type { MenuTemplateData, QrTemplateData } from "./templates";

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

export const QR_PRESETS: { name: L; data: QrTemplateData }[] = [
  { name: { fr: "Classique noir & blanc", ar: "كلاسيكي أسود وأبيض", en: "Classic black & white" }, data: { fg: "#000000", bg: "#ffffff", logo: false, sizeMm: 50, bleedMm: 3, marks: true } },
  { name: { fr: "Bleu Sidi Bou Saïd", ar: "أزرق سيدي بوسعيد", en: "Sidi Bou Said blue" }, data: { fg: "#1d3a8a", bg: "#ffffff", logo: true, sizeMm: 60, bleedMm: 3, marks: true } },
  { name: { fr: "Encre sur crème", ar: "حبر على كريم", en: "Ink on cream" }, data: { fg: "#1f2937", bg: "#fdf6e3", logo: false, sizeMm: 50, bleedMm: 3, marks: true } },
  { name: { fr: "Petit autocollant 30 mm", ar: "ملصق صغير 30 مم", en: "Small 30 mm sticker" }, data: { fg: "#000000", bg: "#ffffff", logo: false, sizeMm: 30, bleedMm: 2, marks: false } },
  { name: { fr: "Chevalet de table 100 mm", ar: "حامل طاولة 100 مم", en: "Table tent 100 mm" }, data: { fg: "#0f172a", bg: "#ffffff", logo: true, sizeMm: 100, bleedMm: 3, marks: true } },
];
