/**
 * Demo data: admin + designer, 2 clients/restaurants (with menus, subscriptions,
 * short links), 24 delivery zones, catalogue + pack, and one order per status.
 *
 *   pnpm db:seed          # refuses to wipe a DB that already has orders unless SEED_FORCE=1
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import { closeDb, createDb } from "../src/db/client";
import * as s from "../src/db/schema";
import { GOVERNORATES } from "../src/lib/data/governorates";
import { SETTINGS_DEFAULTS } from "../src/lib/settings-defaults";

const db = createDb(process.env.DATABASE_URL);
const PASSWORD = process.env.SEED_PASSWORD ?? "Bonna2026!";
const L = (fr: string, ar: string, en: string) => ({ fr, ar, en });

async function wipe() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from orders`)).rows as { n: number }[];
  if (n > 0 && process.env.SEED_FORCE !== "1") {
    throw new Error(`Database already has ${n} orders. Re-run with SEED_FORCE=1 to wipe and reseed.`);
  }
  const tables = [
    "link_scans", "short_links", "notification_log", "approvals", "proof_comments", "proofs", "design_briefs",
    "payments", "order_status_history", "order_items", "orders", "subscriptions", "menu_item_translations",
    "menu_items", "menu_category_translations", "menu_categories", "menus", "restaurants", "clients",
    "pack_items", "packs", "price_tiers", "product_options", "products", "delivery_zones", "settings", "templates", "audit_log",
    "file_blobs", "uploads", "rate_limits", "verifications", "accounts", "sessions", "users",
  ];
  await db.execute(sql.raw(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`));
  await db.execute(sql`ALTER SEQUENCE order_number_seq RESTART WITH 1000`);
}

async function createUser(name: string, email: string, role: "admin" | "designer" | "client", phone?: string) {
  const [u] = await db
    .insert(s.users)
    .values({ name, email, role, phone, emailVerified: true })
    .returning();
  await db.insert(s.accounts).values({
    userId: u.id,
    accountId: u.id,
    providerId: "credential",
    password: await hashPassword(PASSWORD),
  });
  return u;
}

async function pngUpload(opts: {
  ownerUserId: string | null;
  kind: (typeof s.uploadKind.enumValues)[number];
  visibility: "public" | "private";
  label: string;
  color: string;
  width?: number;
  height?: number;
  orderId?: string;
}) {
  const width = opts.width ?? 1240;
  const height = opts.height ?? 1754;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="${opts.color}"/>
    <rect x="60" y="60" width="${width - 120}" height="${height - 120}" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="20 12"/>
    <text x="50%" y="45%" font-family="sans-serif" font-size="${Math.round(width / 14)}" fill="#fff" text-anchor="middle">${opts.label}</text>
    <text x="50%" y="55%" font-family="sans-serif" font-size="${Math.round(width / 28)}" fill="#fff" text-anchor="middle">Bonna · demo</text>
  </svg>`;
  const data = await sharp(Buffer.from(svg)).png().withMetadata({ density: 150 }).toBuffer();
  const key = `seed/${randomUUID()}.png`;
  await db.insert(s.fileBlobs).values({ key, contentType: "image/png", sizeBytes: data.length, data });
  const [u] = await db
    .insert(s.uploads)
    .values({
      ownerUserId: opts.ownerUserId,
      orderId: opts.orderId,
      kind: opts.kind,
      visibility: opts.visibility,
      storageKey: key,
      filename: `${opts.label.replace(/\W+/g, "-").toLowerCase()}.png`,
      mimeType: "image/png",
      sizeBytes: data.length,
      width,
      height,
      dpi: 150,
    })
    .returning();
  return u;
}

async function main() {
  console.log("Seeding…");
  await wipe();

  /* settings + zones */
  await db.insert(s.settings).values(Object.entries(SETTINGS_DEFAULTS).map(([key, value]) => ({ key, value })));
  await db.insert(s.deliveryZones).values(
    GOVERNORATES.map((g, i) => ({ code: g.code, name: L(g.fr, g.ar, g.en), feeMillimes: g.fee, position: i })),
  );

  /* users */
  const admin = await createUser("Admin Bonna", "admin@bonna.tn", "admin", "21620000000");
  const designer = await createUser("Sami Designer", "designer@bonna.tn", "designer", "21620000001");
  const u1 = await createUser("Amine Ben Salah", "amine@example.tn", "client", "21622111222");
  const u2 = await createUser("Leila Trabelsi", "leila@example.tn", "client", "21655333444");
  const [c1] = await db
    .insert(s.clients)
    .values({ userId: u1.id, companyName: "Café El Medina SARL", phone: "22111222", whatsapp: "21622111222", governorate: "tunis", city: "Tunis", address: "12 Rue de la Kasbah" })
    .returning();
  const [c2] = await db
    .insert(s.clients)
    .values({ userId: u2.id, companyName: "Dar Yasmine", phone: "55333444", whatsapp: "21655333444", governorate: "nabeul", city: "Hammamet", address: "Avenue de la Paix, Yasmine Hammamet" })
    .returning();

  /* catalogue */
  const insertProduct = async (
    p: typeof s.products.$inferInsert,
    tiers: [number, number][],
    options: Omit<typeof s.productOptions.$inferInsert, "productId">[],
  ) => {
    const [row] = await db.insert(s.products).values(p).returning();
    await db.insert(s.priceTiers).values(tiers.map(([minQuantity, unitPriceMillimes]) => ({ productId: row.id, minQuantity, unitPriceMillimes })));
    if (options.length) await db.insert(s.productOptions).values(options.map((o, i) => ({ ...o, productId: row.id, position: i })));
    return row;
  };

  const menuA4 = await insertProduct(
    {
      slug: "menu-imprime",
      category: "menu",
      name: L("Menu imprimé", "قائمة مطبوعة", "Printed menu"),
      description: L(
        "Menu recto-verso sur papier épais, idéal pour cafés et restaurants.",
        "قائمة على وجهين على ورق سميك، مثالية للمقاهي والمطاعم.",
        "Double-sided menu on thick paper, perfect for cafés and restaurants.",
      ),
      specs: { widthMm: 210, heightMm: 297, bleedMm: 3 },
      designFeeMillimes: 30000,
      position: 1,
    },
    [[1, 15000], [5, 12000], [10, 10000], [25, 8500]],
    [
      { group: "size", code: "a4", label: L("A4", "A4", "A4"), priceMode: "add_per_unit", value: 0, isDefault: true, specs: { widthMm: 210, heightMm: 297 } },
      { group: "size", code: "a3", label: L("A3 (dépliant)", "A3 (مطوية)", "A3 (folded)"), priceMode: "add_per_unit", value: 6000, specs: { widthMm: 297, heightMm: 420 } },
      { group: "paper", code: "300g", label: L("Couché 300 g", "ورق 300 غ", "300 gsm coated"), priceMode: "add_per_unit", value: 0, isDefault: true },
      { group: "paper", code: "350g", label: L("Couché 350 g", "ورق 350 غ", "350 gsm coated"), priceMode: "add_per_unit", value: 1000 },
      { group: "finish", code: "matte", label: L("Mat", "مطفي", "Matte"), priceMode: "add_per_unit", value: 0, isDefault: true },
      { group: "finish", code: "laminated", label: L("Plastifié (lavable)", "مغلف (قابل للغسل)", "Laminated (wipeable)"), priceMode: "add_per_unit", value: 2500 },
    ],
  );
  const cards = await insertProduct(
    {
      slug: "cartes-de-visite",
      category: "business_card",
      name: L("Cartes de visite", "بطاقات أعمال", "Business cards"),
      description: L("Format 85 × 55 mm, impression haute qualité.", "مقاس 85 × 55 مم، طباعة عالية الجودة.", "85 × 55 mm, high-quality print."),
      specs: { widthMm: 85, heightMm: 55, bleedMm: 2 },
      designFeeMillimes: 20000,
      minQuantity: 100,
      position: 2,
    },
    [[100, 250], [250, 180], [500, 120], [1000, 90]],
    [
      { group: "sides", code: "recto", label: L("Recto", "وجه واحد", "Single-sided"), priceMode: "multiplier", value: 1000, isDefault: true },
      { group: "sides", code: "recto_verso", label: L("Recto-verso", "وجهان", "Double-sided"), priceMode: "multiplier", value: 1300 },
      { group: "finish", code: "matte", label: L("Mat", "مطفي", "Matte"), priceMode: "add_per_unit", value: 0, isDefault: true },
      { group: "finish", code: "soft_touch", label: L("Soft-touch", "ملمس ناعم", "Soft-touch"), priceMode: "add_per_unit", value: 40 },
    ],
  );
  const qrStand = await insertProduct(
    {
      slug: "presentoir-qr-table",
      category: "qr_stand",
      name: L("Présentoir QR de table", "حامل QR للطاولة", "Table QR stand"),
      description: L("Présentoir en acrylique avec QR code vers votre menu digital.", "حامل أكريليك برمز QR نحو قائمتك الرقمية.", "Acrylic stand with a QR code to your digital menu."),
      specs: { widthMm: 105, heightMm: 148, bleedMm: 3 },
      position: 3,
    },
    [[1, 18000], [10, 15000], [25, 13000]],
    [
      { group: "size", code: "a6", label: L("A6", "A6", "A6"), priceMode: "add_per_unit", value: 0, isDefault: true, specs: { widthMm: 105, heightMm: 148 } },
      { group: "size", code: "a5", label: L("A5", "A5", "A5"), priceMode: "add_per_unit", value: 5000, specs: { widthMm: 148, heightMm: 210 } },
    ],
  );
  const nfcStand = await insertProduct(
    {
      slug: "presentoir-nfc-avis-google",
      category: "nfc_stand",
      name: L("Présentoir NFC avis Google", "حامل NFC لتقييمات Google", "NFC Google review stand"),
      description: L("Vos clients approchent leur téléphone ou scannent le QR pour laisser un avis Google.", "يقرّب الحريف هاتفه أو يمسح الرمز لترك تقييم على Google.", "Customers tap their phone or scan the QR to leave a Google review."),
      specs: { widthMm: 100, heightMm: 150, bleedMm: 3 },
      position: 4,
    },
    [[1, 45000], [5, 40000], [10, 36000]],
    [
      { group: "color", code: "black", label: L("Noir", "أسود", "Black"), priceMode: "add_per_unit", value: 0, isDefault: true },
      { group: "color", code: "white", label: L("Blanc", "أبيض", "White"), priceMode: "add_per_unit", value: 0 },
    ],
  );
  const stickers = await insertProduct(
    {
      slug: "stickers-qr",
      category: "sticker",
      name: L("Stickers QR", "ملصقات QR", "QR stickers"),
      description: L("Stickers vinyle résistants pour tables, vitrines et comptoirs.", "ملصقات فينيل مقاومة للطاولات والواجهات.", "Durable vinyl stickers for tables, windows and counters."),
      specs: { widthMm: 80, heightMm: 80, bleedMm: 2 },
      minQuantity: 50,
      position: 5,
    },
    [[50, 600], [100, 450], [250, 350]],
    [
      { group: "shape", code: "square", label: L("Carré", "مربع", "Square"), priceMode: "add_per_unit", value: 0, isDefault: true },
      { group: "shape", code: "round", label: L("Rond", "دائري", "Round"), priceMode: "add_per_unit", value: 50 },
    ],
  );
  void stickers;

  const [pack] = await db
    .insert(s.packs)
    .values({
      slug: "cafe-starter",
      name: L("Pack Café Starter", "باقة انطلاق المقهى", "Café Starter Pack"),
      description: L(
        "5 menus, 10 présentoirs QR, 1 présentoir NFC avis Google, 500 cartes de visite et 12 mois de menu digital Standard.",
        "5 قوائم، 10 حوامل QR، حامل NFC لتقييمات Google، 500 بطاقة أعمال و12 شهراً من القائمة الرقمية.",
        "5 menus, 10 QR stands, 1 NFC Google-review stand, 500 business cards and 12 months of Standard digital menu.",
      ),
      priceMillimes: 549000,
      menuPlan: "standard",
      menuMonths: 12,
    })
    .returning();
  await db.insert(s.packItems).values([
    { packId: pack.id, productId: menuA4.id, quantity: 5, options: { size: "a4", paper: "300g", finish: "laminated" }, position: 0 },
    { packId: pack.id, productId: qrStand.id, quantity: 10, options: { size: "a6" }, position: 1 },
    { packId: pack.id, productId: nfcStand.id, quantity: 1, options: { color: "black" }, position: 2 },
    { packId: pack.id, productId: cards.id, quantity: 500, options: { sides: "recto_verso", finish: "matte" }, position: 3 },
  ]);

  /* restaurants, menus, subscriptions, links */
  const r1Logo = await pngUpload({ ownerUserId: u1.id, kind: "logo", visibility: "public", label: "El Medina", color: "#7c2d12", width: 400, height: 400 });
  const [r1] = await db
    .insert(s.restaurants)
    .values({
      clientId: c1.id,
      slug: "cafe-el-medina",
      name: "Café El Medina",
      tagline: L("Café traditionnel au cœur de la Médina", "مقهى تقليدي في قلب المدينة العتيقة", "Traditional café in the heart of the Medina"),
      logoUploadId: r1Logo.id,
      primaryColor: "#7c2d12",
      accentColor: "#d97706",
      address: "12 Rue de la Kasbah",
      city: "Tunis",
      governorate: "tunis",
      phone: "22111222",
      whatsapp: "21622111222",
      openingHours: { mon: [{ open: "07:00", close: "22:00" }], tue: [{ open: "07:00", close: "22:00" }], wed: [{ open: "07:00", close: "22:00" }], thu: [{ open: "07:00", close: "22:00" }], fri: [{ open: "07:00", close: "23:00" }], sat: [{ open: "08:00", close: "23:00" }], sun: [{ open: "08:00", close: "20:00" }] },
      wifiSsid: "ElMedina-Guest",
      wifiPassword: "medina2026",
      socials: { instagram: "https://instagram.com/cafeelmedina" },
      googlePlaceId: "ChIJDEMO_PLACE_ID_MEDINA",
    })
    .returning();
  const [r2] = await db
    .insert(s.restaurants)
    .values({
      clientId: c2.id,
      slug: "dar-yasmine",
      name: "Dar Yasmine",
      tagline: L("Cuisine tunisienne & méditerranéenne", "مطبخ تونسي ومتوسطي", "Tunisian & Mediterranean cuisine"),
      primaryColor: "#065f46",
      accentColor: "#f59e0b",
      address: "Avenue de la Paix",
      city: "Hammamet",
      governorate: "nabeul",
      phone: "55333444",
      whatsapp: "21655333444",
      wifiSsid: "DarYasmine",
      wifiPassword: "yasmine-wifi",
      socials: { instagram: "https://instagram.com/daryasmine", facebook: "https://facebook.com/daryasmine" },
      googlePlaceId: "ChIJDEMO_PLACE_ID_YASMINE",
    })
    .returning();

  const seedMenu = async (
    restaurantId: string,
    languages: string[],
    cats: {
      name: Record<string, string>;
      items: {
        name: Record<string, string>; desc?: Record<string, string>; price: number; tags?: string[]; lunch?: number; dinner?: number; available?: boolean;
        allergens?: string[];
        options?: { name: Record<string, string>; multiple?: boolean; required?: boolean; maxSelect?: number; options: { name: Record<string, string>; delta?: number }[] }[];
      }[];
    }[],
  ) => {
    const [menu] = await db.insert(s.menus).values({ restaurantId, languages, defaultLanguage: "fr", lunchStart: "11:30", lunchEnd: "15:30", dinnerStart: "18:30", dinnerEnd: "23:30" }).returning();
    for (const [ci, cat] of cats.entries()) {
      const [c] = await db.insert(s.menuCategories).values({ menuId: menu.id, position: ci }).returning();
      await db.insert(s.menuCategoryTranslations).values(Object.entries(cat.name).map(([locale, name]) => ({ categoryId: c.id, locale, name })));
      for (const [ii, it] of cat.items.entries()) {
        const [item] = await db
          .insert(s.menuItems)
          .values({ categoryId: c.id, position: ii, priceMillimes: it.price, priceLunchMillimes: it.lunch, priceDinnerMillimes: it.dinner, tags: it.tags ?? [], allergens: it.allergens ?? [], available: it.available ?? true })
          .returning();
        for (const [gi, g] of (it.options ?? []).entries()) {
          const [group] = await db
            .insert(s.menuItemOptionGroups)
            .values({ itemId: item.id, name: g.name, multiple: !!g.multiple, required: !!g.required, minSelect: g.required ? 1 : 0, maxSelect: g.multiple ? (g.maxSelect ?? null) : 1, position: gi })
            .returning();
          await db.insert(s.menuItemOptions).values(g.options.map((o, oi) => ({ groupId: group.id, name: o.name, priceDeltaMillimes: o.delta ?? 0, position: oi })));
        }
        await db.insert(s.menuItemTranslations).values(
          Object.entries(it.name).map(([locale, name]) => ({ itemId: item.id, locale, name, description: it.desc?.[locale] })),
        );
      }
    }
    return menu;
  };

  await seedMenu(r1.id, ["fr", "ar", "en"], [
    {
      name: { fr: "Boissons chaudes", ar: "مشروبات ساخنة", en: "Hot drinks" },
      items: [
        { name: { fr: "Café express", ar: "قهوة اكسبريس", en: "Espresso" }, price: 1800 },
        { name: { fr: "Capucin", ar: "كابوسان", en: "Capucin" }, price: 2000 },
        { name: { fr: "Thé à la menthe", ar: "تاي بالنعناع", en: "Mint tea" }, desc: { fr: "Thé vert, menthe fraîche", ar: "شاي أخضر بالنعناع الطازج", en: "Green tea, fresh mint" }, price: 2500 },
        { name: { fr: "Thé aux pignons", ar: "تاي بالبوفريوة", en: "Pine-nut tea" }, price: 4500, tags: ["chef"] },
      ],
    },
    {
      name: { fr: "Pâtisseries", ar: "حلويات", en: "Pastries" },
      items: [
        { name: { fr: "Bambalouni", ar: "بمبالوني", en: "Bambalouni" }, desc: { fr: "Beignet de Sidi Bou Saïd", ar: "فطيرة سيدي بوسعيد", en: "Sidi Bou Said doughnut" }, price: 1500, tags: ["vegetarian"] },
        { name: { fr: "Makroudh", ar: "مقروض", en: "Makroudh" }, price: 1200, tags: ["vegetarian"] },
        { name: { fr: "Baklawa", ar: "بقلاوة", en: "Baklava" }, price: 2500, available: false },
      ],
    },
  ]);
  await seedMenu(r2.id, ["fr", "ar", "en", "de", "it"], [
    {
      name: { fr: "Entrées", ar: "مقبلات", en: "Starters", de: "Vorspeisen", it: "Antipasti" },
      items: [
        { name: { fr: "Brik à l'œuf", ar: "بريك بالعظم", en: "Egg brik", de: "Brik mit Ei", it: "Brik all'uovo" }, price: 4000, allergens: ["gluten", "eggs"] },
        { name: { fr: "Salade méchouia", ar: "سلطة مشوية", en: "Mechouia salad", de: "Mechouia-Salat", it: "Insalata mechouia" }, price: 7000, tags: ["spicy", "vegetarian"] },
      ],
    },
    {
      name: { fr: "Plats", ar: "أطباق رئيسية", en: "Mains", de: "Hauptgerichte", it: "Piatti" },
      items: [
        { name: { fr: "Couscous au poisson", ar: "كسكسي بالحوت", en: "Fish couscous", de: "Fisch-Couscous", it: "Cuscus di pesce" }, price: 28000, lunch: 24000, dinner: 28000, tags: ["chef"] },
        { name: { fr: "Ojja merguez", ar: "عجة مرقاز", en: "Merguez ojja", de: "Ojja mit Merguez", it: "Ojja con merguez" }, price: 16000, tags: ["spicy"] },
        {
          name: { fr: "Grillade mixte", ar: "مشوي مشكل", en: "Mixed grill", de: "Gemischter Grill", it: "Grigliata mista" },
          price: 35000,
          allergens: ["mustard"],
          options: [
            {
              name: { fr: "Cuisson", ar: "درجة الطهي", en: "Cooking", de: "Garstufe", it: "Cottura" },
              required: true,
              options: [
                { name: { fr: "Saignant", ar: "نصف مستوي", en: "Rare", de: "Blutig", it: "Al sangue" } },
                { name: { fr: "À point", ar: "متوسط", en: "Medium", de: "Medium", it: "Media" } },
                { name: { fr: "Bien cuit", ar: "مستوي جيدًا", en: "Well done", de: "Durchgebraten", it: "Ben cotta" } },
              ],
            },
            {
              name: { fr: "Suppléments", ar: "إضافات", en: "Extras", de: "Extras", it: "Extra" },
              multiple: true,
              maxSelect: 2,
              options: [
                { name: { fr: "Frites", ar: "بطاطا مقلية", en: "Fries", de: "Pommes", it: "Patatine" }, delta: 3000 },
                { name: { fr: "Salade", ar: "سلطة", en: "Salad", de: "Salat", it: "Insalata" }, delta: 2500 },
              ],
            },
          ],
        },
      ],
    },
  ]);

  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const addDays = (n: number) => new Date(today.getTime() + n * 86400000);
  await db.insert(s.subscriptions).values([
    { restaurantId: r1.id, plan: "standard", billingCycle: "yearly", priceMillimes: 300000, startsOn: iso(addDays(-200)), endsOn: iso(addDays(165)), lastRenewedAt: addDays(-200), renewedById: admin.id },
    { restaurantId: r2.id, plan: "premium", billingCycle: "monthly", priceMillimes: 50000, startsOn: iso(addDays(-20)), endsOn: iso(addDays(10)), lastRenewedAt: addDays(-20), renewedById: admin.id },
  ]);

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const reviewUrl = (placeId: string) => `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
  const links = await db.insert(s.shortLinks).values([
    { code: "medina-menu", restaurantId: r1.id, kind: "menu", targetUrl: `${appUrl}/m/cafe-el-medina`, label: "Menu — tables", createdById: admin.id },
    { code: "medina-avis", restaurantId: r1.id, kind: "review", targetUrl: reviewUrl(r1.googlePlaceId!), label: "Avis Google — NFC", createdById: admin.id },
    { code: "yasmine-menu", restaurantId: r2.id, kind: "menu", targetUrl: `${appUrl}/m/dar-yasmine`, label: "Menu", createdById: admin.id },
    { code: "yasmine-wifi", restaurantId: r2.id, kind: "wifi", targetUrl: `${appUrl}/wifi/yasmine-wifi`, label: "Wi-Fi", createdById: admin.id },
  ]).returning();

  // Demo scans over the last 30 days (anonymous: device class / OS / browser / country only).
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const scans: (typeof s.linkScans.$inferInsert)[] = [];
  for (const link of links) {
    const perDay = link.kind === "menu" ? 6 : 1.5;
    for (let d = 0; d < 30; d++) {
      const n = Math.round(perDay * (0.4 + rnd() * 1.2) * (d % 7 >= 5 ? 1.5 : 1));
      for (let k = 0; k < n; k++) {
        const ios = rnd() < 0.35;
        scans.push({
          linkId: link.id,
          scannedAt: new Date(today.getTime() - d * 86400000 - Math.floor(rnd() * 86400000)),
          device: rnd() < 0.93 ? "mobile" : pick(["tablet", "desktop"]),
          os: ios ? "iOS" : "Android",
          browser: ios ? "Safari" : pick(["Chrome", "Samsung Internet", "In-app"]),
          country: rnd() < 0.8 ? "TN" : pick(["FR", "DE", "IT", "DZ", "LY"]),
        });
      }
    }
  }
  if (scans.length) await db.insert(s.linkScans).values(scans);


  /* orders: one per status */
  const depositPercent = SETTINGS_DEFAULTS.deposit_percent;
  const statusPath: s.OrderStatus[] = ["brief_received", "in_design", "proof_sent", "changes_requested", "approved", "deposit_pending", "deposit_paid", "printing", "shipped", "delivered", "completed"];
  const allStatuses: s.OrderStatus[] = [...statusPath, "cancelled"];

  const designStatusFor = (st: s.OrderStatus): (typeof s.itemDesignStatus.enumValues)[number] => {
    switch (st) {
      case "brief_received": return "awaiting_brief";
      case "in_design": return "in_design";
      case "proof_sent": return "proof_sent";
      case "changes_requested": return "changes_requested";
      case "cancelled": return "in_design";
      default: return "approved";
    }
  };

  for (const [i, status] of allStatuses.entries()) {
    const client = i % 2 === 0 ? { c: c1, u: u1, r: r1, gov: "tunis" } : { c: c2, u: u2, r: r2, gov: "nabeul" };
    const qty = 10;
    const unit = 10000 + 2500; // tier 10 + laminated
    const line = qty * unit + 30000; // + design fee
    const delivery = client.gov === "tunis" ? 7000 : 8000;
    const total = line + delivery;
    const deposit = Math.round((total * depositPercent) / 100 / 100) * 100;
    const [{ seq }] = (await db.execute(sql`select nextval('order_number_seq')::int as seq`)).rows as { seq: number }[];
    const createdAt = new Date(today.getTime() - (allStatuses.length - i) * 2 * 86400000);

    const [order] = await db
      .insert(s.orders)
      .values({
        number: `BN-${today.getFullYear()}-${seq}`,
        clientId: client.c.id,
        restaurantId: client.r.id,
        status,
        contactName: client.u.name,
        contactPhone: client.u.phone ?? "",
        contactEmail: client.u.email,
        governorate: client.gov,
        city: client.c.city,
        address: client.c.address ?? "",
        subtotalMillimes: line,
        deliveryFeeMillimes: delivery,
        totalMillimes: total,
        depositPercent,
        depositMillimes: deposit,
        paymentMethod: i % 3 === 0 ? "d17" : "bank_transfer",
        assignedDesignerId: status === "brief_received" ? null : designer.id,
        approvedAt: statusPath.indexOf(status) >= statusPath.indexOf("approved") ? createdAt : null,
        cancelledReason: status === "cancelled" ? "Client a changé d'avis (démo)" : null,
        createdAt,
      })
      .returning();

    const [item] = await db
      .insert(s.orderItems)
      .values({
        orderId: order.id,
        productId: menuA4.id,
        name: menuA4.name,
        options: [
          { group: "size", code: "a4", label: L("A4", "A4", "A4") },
          { group: "paper", code: "300g", label: L("Couché 300 g", "ورق 300 غ", "300 gsm coated") },
          { group: "finish", code: "laminated", label: L("Plastifié (lavable)", "مغلف (قابل للغسل)", "Laminated (wipeable)") },
        ],
        quantity: qty,
        unitPriceMillimes: unit,
        lineTotalMillimes: line,
        designMode: "we_design",
        designStatus: designStatusFor(status),
        freeRevisions: 2,
        revisionsUsed: status === "changes_requested" ? 1 : 0,
      })
      .returning();

    await db.insert(s.designBriefs).values({
      orderItemId: item.id,
      businessName: client.r.name,
      menuContent: "Café express 1,800\nCapucin 2,000\nThé à la menthe 2,500",
      colors: [client.r.primaryColor, client.r.accentColor],
      style: "Traditionnel, motifs de zellige",
      notes: "Ajouter le QR code du menu digital au dos.",
    });

    // history along the happy path up to the current status
    const reached = status === "cancelled" ? ["brief_received", "in_design", "cancelled"] : statusPath.slice(0, statusPath.indexOf(status) + 1);
    let prev: s.OrderStatus | null = null;
    for (const [hi, st] of (reached as s.OrderStatus[]).entries()) {
      await db.insert(s.orderStatusHistory).values({
        orderId: order.id,
        fromStatus: prev,
        toStatus: st,
        actorId: hi === 0 ? client.u.id : st === "changes_requested" || st === "approved" ? client.u.id : admin.id,
        createdAt: new Date(createdAt.getTime() + hi * 3600000),
      });
      prev = st;
    }

    // proofs for statuses past design
    const proofStage = ["proof_sent", "changes_requested", "approved", "deposit_pending", "deposit_paid", "printing", "shipped", "delivered", "completed"];
    if (proofStage.includes(status)) {
      const up = await pngUpload({ ownerUserId: designer.id, orderId: order.id, kind: "proof", visibility: "private", label: `${client.r.name} v1`, color: client.r.primaryColor });
      const [proof] = await db.insert(s.proofs).values({ orderItemId: item.id, version: 1, uploadId: up.id, createdById: designer.id, note: "Première proposition" }).returning();
      if (status === "changes_requested") {
        await db.insert(s.proofComments).values([
          { proofId: proof.id, authorId: client.u.id, x: 42.5, y: 18.2, body: "Agrandir le logo s'il vous plaît" },
          { proofId: proof.id, authorId: client.u.id, body: "Pouvez-vous ajouter les prix en arabe aussi ?" },
        ]);
      }
      if (!["proof_sent", "changes_requested"].includes(status)) {
        await db.update(s.proofs).set({ lockedAt: createdAt }).where(sql`${s.proofs.id} = ${proof.id}`);
        await db.update(s.orderItems).set({ approvedProofId: proof.id }).where(sql`${s.orderItems.id} = ${item.id}`);
        await db.insert(s.approvals).values({ proofId: proof.id, orderItemId: item.id, userId: client.u.id, version: 1 });
      }
    }

    // payments
    if (status === "deposit_pending") {
      const receipt = await pngUpload({ ownerUserId: client.u.id, orderId: order.id, kind: "receipt", visibility: "private", label: "Reçu D17", color: "#334155", width: 600, height: 900 });
      await db.insert(s.payments).values({ orderId: order.id, type: "deposit", method: order.paymentMethod, amountMillimes: deposit, status: "submitted", receiptUploadId: receipt.id, reference: "D17-DEMO-001" });
    }
    if (["deposit_paid", "printing", "shipped", "delivered", "completed"].includes(status)) {
      await db.insert(s.payments).values({ orderId: order.id, type: "deposit", method: order.paymentMethod, amountMillimes: deposit, status: "confirmed", confirmedById: admin.id, confirmedAt: createdAt, createdAt });
    }
    if (["delivered", "completed"].includes(status)) {
      await db.insert(s.payments).values({ orderId: order.id, type: "balance", method: "cod", amountMillimes: total - deposit, status: "confirmed", confirmedById: admin.id, confirmedAt: createdAt, createdAt });
    }
  }

  console.log(`Seed complete. Users (password: ${PASSWORD}):
  admin@bonna.tn (admin) · designer@bonna.tn (designer) · amine@example.tn, leila@example.tn (clients)`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeDb(db));
