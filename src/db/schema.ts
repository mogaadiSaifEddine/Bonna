import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const deletedAt = () => timestamp({ withTimezone: true });

/** Localized string map, e.g. { fr: "Menu", ar: "قائمة", en: "Menu" } */
export type LocalizedText = Partial<Record<string, string>>;

/** Option chosen on an ordered item, snapshot at order time (names in the order locale). */
export type MenuOrderItemOption = { group: string; name: string; priceDeltaMillimes: number };

/* -------------------------------------------------------------------------- */
/* Enums                                                                       */
/* -------------------------------------------------------------------------- */

export const userRole = pgEnum("user_role", ["admin", "designer", "client"]);

export const ORDER_STATUSES = [
  "brief_received",
  "in_design",
  "proof_sent",
  "changes_requested",
  "approved",
  "deposit_pending",
  "deposit_paid",
  "printing",
  "shipped",
  "delivered",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const orderStatus = pgEnum("order_status", ORDER_STATUSES);

export const designMode = pgEnum("design_mode", ["we_design", "own_file"]);
export const itemDesignStatus = pgEnum("item_design_status", [
  "awaiting_brief",
  "in_design",
  "proof_sent",
  "changes_requested",
  "approved",
  "not_required",
]);

export const paymentType = pgEnum("payment_type", [
  "deposit",
  "balance",
  "full",
  "extra_revision",
  "subscription",
]);
export const paymentMethod = pgEnum("payment_method", [
  "cod",
  "bank_transfer",
  "d17",
  "online",
]);
export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "submitted",
  "confirmed",
  "rejected",
  "refunded",
]);

export const uploadKind = pgEnum("upload_kind", [
  "logo",
  "brief_asset",
  "print_file",
  "proof",
  "receipt",
  "menu_photo",
  "menu_file",
  "restaurant_image",
  "product_image",
  "qr_logo",
  "other",
]);
export const uploadVisibility = pgEnum("upload_visibility", ["public", "private"]);

export const productCategory = pgEnum("product_category", [
  "menu",
  "business_card",
  "qr_stand",
  "nfc_stand",
  "sticker",
  "flyer",
  "digital_menu",
  "other",
]);
export const optionPriceMode = pgEnum("option_price_mode", [
  "add_per_unit", // + value millimes per unit
  "add_flat", // + value millimes once per line
  "multiplier", // unit price * value / 1000 (value in permille, 1000 = x1)
]);

export const menuPlan = pgEnum("menu_plan", ["basic", "standard", "premium"]);
export const billingCycle = pgEnum("billing_cycle", ["monthly", "yearly"]);
export const subscriptionStatus = pgEnum("subscription_status", ["active", "cancelled"]);

export const linkKind = pgEnum("link_kind", [
  "menu",
  "review",
  "wifi",
  "instagram",
  "facebook",
  "tiktok",
  "url",
]);

export const orderNumberSeq = pgSequence("order_number_seq", { startWith: 1000 });

/* -------------------------------------------------------------------------- */
/* Auth (Better Auth)                                                          */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    role: userRole().notNull().default("client"),
    phone: text(),
    locale: text().notNull().default("fr"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull(),
    ipAddress: text(),
    userAgent: text(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.token), index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

/* -------------------------------------------------------------------------- */
/* Files                                                                       */
/* -------------------------------------------------------------------------- */

export const uploads = pgTable(
  "uploads",
  {
    id: id(),
    ownerUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    orderId: uuid(),
    kind: uploadKind().notNull(),
    visibility: uploadVisibility().notNull().default("private"),
    storageKey: text().notNull(),
    filename: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    width: integer(),
    height: integer(),
    dpi: integer(),
    pages: integer(),
    meta: jsonb().$type<Record<string, unknown>>(),
    createdAt: createdAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    uniqueIndex("uploads_storage_key_uq").on(t.storageKey),
    index("uploads_owner_idx").on(t.ownerUserId),
    index("uploads_order_idx").on(t.orderId),
  ],
);

/** v1 storage driver: file bytes kept in Postgres (see src/lib/storage). */
export const fileBlobs = pgTable("file_blobs", {
  key: text().primaryKey(),
  contentType: text().notNull(),
  sizeBytes: integer().notNull(),
  data: bytea().notNull(),
  createdAt: createdAt(),
});

/* -------------------------------------------------------------------------- */
/* Clients & restaurants                                                       */
/* -------------------------------------------------------------------------- */

export const clients = pgTable(
  "clients",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    companyName: text(),
    phone: text(),
    whatsapp: text(),
    governorate: text(),
    city: text(),
    address: text(),
    notes: text(),
    /** Set when the client's one free trial was started (one trial per client, not per restaurant). */
    trialUsedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex("clients_user_uq").on(t.userId)],
);

export type OpeningHours = Partial<
  Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", { open: string; close: string }[]>
>;
export type SocialLinks = Partial<
  Record<"instagram" | "facebook" | "tiktok" | "website", string>
>;

export const restaurants = pgTable(
  "restaurants",
  {
    id: id(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    slug: text().notNull(),
    name: text().notNull(),
    tagline: jsonb().$type<LocalizedText>(),
    logoUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    coverUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    primaryColor: text().notNull().default("#1f2937"),
    accentColor: text().notNull().default("#f59e0b"),
    address: text(),
    city: text(),
    governorate: text(),
    phone: text(),
    whatsapp: text(),
    openingHours: jsonb().$type<OpeningHours>(),
    wifiSsid: text(),
    wifiPassword: text(),
    wifiSecurity: text().default("WPA"),
    socials: jsonb().$type<SocialLinks>(),
    googlePlaceId: text(),
    /** Public-menu design (fonts, colours, layout…); null = defaults. See lib/menu-theme.ts. */
    menuTheme: jsonb().$type<Record<string, unknown>>(),
    /** "About us" section of the public menu: localized text + optional picture. */
    about: jsonb().$type<{ text: LocalizedText; imageUploadId?: string | null }>(),
    /** Orders v1 settings: see RestaurantOrdering. Null = ordering never configured. */
    ordering: jsonb().$type<RestaurantOrdering>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex("restaurants_slug_uq").on(t.slug), index("restaurants_client_idx").on(t.clientId)],
);

/* -------------------------------------------------------------------------- */
/* Restaurant team (per-restaurant staff accounts: waiters, managers)          */
/* -------------------------------------------------------------------------- */

/** Role of a team member inside one restaurant (not a global user role). */
export const restaurantMemberRole = pgEnum("restaurant_member_role", ["waiter", "manager"]);

/**
 * A user's membership in a restaurant's team. Grants the orders board (waiter) and
 * menu availability + stats (manager); never billing, design, links or other restaurants.
 */
export const restaurantMembers = pgTable(
  "restaurant_members",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: restaurantMemberRole().notNull().default("waiter"),
    active: boolean().notNull().default(true),
    createdByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("restaurant_members_uq").on(t.restaurantId, t.userId),
    index("restaurant_members_user_idx").on(t.userId),
  ],
);

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                   */
/* -------------------------------------------------------------------------- */

export type ProductSpecs = {
  widthMm?: number;
  heightMm?: number;
  bleedMm?: number;
  pages?: number;
  material?: string;
};

export const products = pgTable(
  "products",
  {
    id: id(),
    slug: text().notNull(),
    category: productCategory().notNull(),
    name: jsonb().$type<LocalizedText>().notNull(),
    description: jsonb().$type<LocalizedText>(),
    imageUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    specs: jsonb().$type<ProductSpecs>(),
    requiresDesign: boolean().notNull().default(true),
    allowOwnFile: boolean().notNull().default(true),
    freeRevisions: integer().notNull().default(2),
    /** Flat design fee per order line when "we design it" (millimes). */
    designFeeMillimes: integer().notNull().default(0),
    minQuantity: integer().notNull().default(1),
    active: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex("products_slug_uq").on(t.slug), index("products_category_idx").on(t.category)],
);

export const productOptions = pgTable(
  "product_options",
  {
    id: id(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Option group: size, paper, finish, sides, ... */
    group: text().notNull(),
    code: text().notNull(),
    label: jsonb().$type<LocalizedText>().notNull(),
    priceMode: optionPriceMode().notNull().default("add_per_unit"),
    /** millimes (add_*) or permille (multiplier). */
    value: integer().notNull().default(0),
    isDefault: boolean().notNull().default(false),
    specs: jsonb().$type<ProductSpecs>(),
    position: integer().notNull().default(0),
  },
  (t) => [
    index("product_options_product_idx").on(t.productId),
    uniqueIndex("product_options_code_uq").on(t.productId, t.group, t.code),
  ],
);

export const priceTiers = pgTable(
  "price_tiers",
  {
    id: id(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    minQuantity: integer().notNull(),
    unitPriceMillimes: integer().notNull(),
  },
  (t) => [uniqueIndex("price_tiers_product_qty_uq").on(t.productId, t.minQuantity)],
);

export const packs = pgTable(
  "packs",
  {
    id: id(),
    slug: text().notNull(),
    name: jsonb().$type<LocalizedText>().notNull(),
    description: jsonb().$type<LocalizedText>(),
    imageUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    priceMillimes: integer().notNull(),
    /** Digital menu subscription included in the pack, if any. */
    menuPlan: menuPlan(),
    menuMonths: integer(),
    active: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex("packs_slug_uq").on(t.slug)],
);

export const packItems = pgTable(
  "pack_items",
  {
    id: id(),
    packId: uuid()
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: integer().notNull(),
    /** Selected option codes by group, e.g. { size: "a4", paper: "350g" } */
    options: jsonb().$type<Record<string, string>>().notNull().default({}),
    position: integer().notNull().default(0),
  },
  (t) => [index("pack_items_pack_idx").on(t.packId), index("pack_items_product_idx").on(t.productId)],
);

export const deliveryZones = pgTable("delivery_zones", {
  code: text().primaryKey(),
  name: jsonb().$type<LocalizedText>().notNull(),
  feeMillimes: integer().notNull(),
  active: boolean().notNull().default(true),
  position: integer().notNull().default(0),
  updatedAt: updatedAt(),
});

/* -------------------------------------------------------------------------- */
/* Orders                                                                      */
/* -------------------------------------------------------------------------- */

export const orders = pgTable(
  "orders",
  {
    id: id(),
    number: text().notNull(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    restaurantId: uuid().references(() => restaurants.id, { onDelete: "set null" }),
    status: orderStatus().notNull().default("brief_received"),
    contactName: text().notNull(),
    contactPhone: text().notNull(),
    contactEmail: text().notNull(),
    governorate: text()
      .notNull()
      .references(() => deliveryZones.code),
    city: text(),
    address: text().notNull(),
    notes: text(),
    locale: text().notNull().default("fr"),
    subtotalMillimes: integer().notNull(),
    deliveryFeeMillimes: integer().notNull(),
    extraFeesMillimes: integer().notNull().default(0),
    totalMillimes: integer().notNull(),
    depositPercent: integer().notNull(),
    depositMillimes: integer().notNull(),
    /** Method chosen at checkout for the deposit. */
    paymentMethod: paymentMethod().notNull(),
    assignedDesignerId: uuid().references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp({ withTimezone: true }),
    cancelledReason: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    uniqueIndex("orders_number_uq").on(t.number),
    index("orders_client_idx").on(t.clientId),
    index("orders_status_idx").on(t.status),
    index("orders_designer_idx").on(t.assignedDesignerId),
    index("orders_restaurant_idx").on(t.restaurantId),
  ],
);

export type OrderItemOptionSnapshot = {
  group: string;
  code: string;
  label: LocalizedText;
}[];

export type PreflightResult = {
  ok: boolean;
  warnings: string[];
  errors: string[];
  widthPx?: number;
  heightPx?: number;
  dpi?: number;
};

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** Child items of a pack point to the pack line. */
    parentItemId: uuid(),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    packId: uuid().references(() => packs.id, { onDelete: "set null" }),
    name: jsonb().$type<LocalizedText>().notNull(),
    options: jsonb().$type<OrderItemOptionSnapshot>().notNull().default([]),
    quantity: integer().notNull(),
    unitPriceMillimes: integer().notNull(),
    lineTotalMillimes: integer().notNull(),
    designMode: designMode(),
    designStatus: itemDesignStatus().notNull().default("not_required"),
    freeRevisions: integer().notNull().default(2),
    revisionsUsed: integer().notNull().default(0),
    approvedProofId: uuid(),
    printFileUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    preflight: jsonb().$type<PreflightResult>(),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    index("order_items_parent_idx").on(t.parentItemId),
    index("order_items_product_idx").on(t.productId),
  ],
);

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: orderStatus(),
    toStatus: orderStatus().notNull(),
    actorId: uuid().references(() => users.id, { onDelete: "set null" }),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index("order_status_history_order_idx").on(t.orderId, t.createdAt)],
);

export const designBriefs = pgTable(
  "design_briefs",
  {
    id: id(),
    orderItemId: uuid()
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    businessName: text(),
    texts: text(),
    menuContent: text(),
    colors: jsonb().$type<string[]>().default([]),
    style: text(),
    references: text(),
    notes: text(),
    logoUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    assetUploadIds: jsonb().$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("design_briefs_item_uq").on(t.orderItemId)],
);

export const proofs = pgTable(
  "proofs",
  {
    id: id(),
    orderItemId: uuid()
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    uploadId: uuid()
      .notNull()
      .references(() => uploads.id, { onDelete: "restrict" }),
    note: text(),
    createdById: uuid().references(() => users.id, { onDelete: "set null" }),
    lockedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("proofs_item_version_uq").on(t.orderItemId, t.version)],
);

export const proofComments = pgTable(
  "proof_comments",
  {
    id: id(),
    proofId: uuid()
      .notNull()
      .references(() => proofs.id, { onDelete: "cascade" }),
    authorId: uuid().references(() => users.id, { onDelete: "set null" }),
    /** Pin position as a percentage (0–100) of the image; null = general comment. */
    x: real(),
    y: real(),
    body: text().notNull(),
    resolved: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("proof_comments_proof_idx").on(t.proofId)],
);

export const approvals = pgTable(
  "approvals",
  {
    id: id(),
    proofId: uuid()
      .notNull()
      .references(() => proofs.id, { onDelete: "restrict" }),
    orderItemId: uuid()
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    version: integer().notNull(),
    ipHash: text(),
    userAgent: text(),
    createdAt: createdAt(),
  },
  (t) => [index("approvals_item_idx").on(t.orderItemId)],
);

/* -------------------------------------------------------------------------- */
/* Menus & subscriptions                                                       */
/* -------------------------------------------------------------------------- */

export const menus = pgTable(
  "menus",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    languages: text().array().notNull().default(sql`ARRAY['fr','ar','en']::text[]`),
    defaultLanguage: text().notNull().default("fr"),
    /** basic plan: a PDF / image menu instead of structured items. */
    menuFileUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    /** "HH:MM" boundaries for time-based prices (Africa/Tunis). */
    lunchStart: text(),
    lunchEnd: text(),
    dinnerStart: text(),
    dinnerEnd: text(),
    published: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("menus_restaurant_uq").on(t.restaurantId)],
);

export const menuCategories = pgTable(
  "menu_categories",
  {
    id: id(),
    menuId: uuid()
      .notNull()
      .references(() => menus.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    active: boolean().notNull().default(true),
    /** Items of this category are suggested as add-ons ("often ordered with") when an item has none of its own. */
    suggestDefault: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("menu_categories_menu_idx").on(t.menuId, t.position)],
);

export const menuCategoryTranslations = pgTable(
  "menu_category_translations",
  {
    categoryId: uuid()
      .notNull()
      .references(() => menuCategories.id, { onDelete: "cascade" }),
    locale: text().notNull(),
    name: text().notNull(),
    description: text(),
    /** Filled by AI translation and not edited by a human since (editor shows an "auto" badge). */
    machineTranslated: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.locale] })],
);

export { MENU_TAGS } from "../lib/menu-tags";

export const menuItems = pgTable(
  "menu_items",
  {
    id: id(),
    categoryId: uuid()
      .notNull()
      .references(() => menuCategories.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    priceMillimes: integer(),
    priceLunchMillimes: integer(),
    priceDinnerMillimes: integer(),
    photoUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    tags: text().array().notNull().default(sql`ARRAY[]::text[]`),
    /** EU 14 allergens (see lib/menu-allergens.ts), separate from tags. */
    allergens: text().array().notNull().default(sql`ARRAY[]::text[]`),
    /** Up to 3 items of the same menu suggested after this one is added to the cart. */
    suggestedItemIds: uuid().array().notNull().default(sql`ARRAY[]::uuid[]`),
    available: boolean().notNull().default(true),
    unavailableUntil: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("menu_items_category_idx").on(t.categoryId, t.position)],
);

/** Option group of a menu item (size, extras, cooking…). Bounds: see lib/menu-options.ts `groupBounds`. */
export const menuItemOptionGroups = pgTable(
  "menu_item_option_groups",
  {
    id: id(),
    itemId: uuid()
      .notNull()
      .references(() => menuItems.id, { onDelete: "cascade" }),
    name: jsonb().$type<LocalizedText>().notNull(),
    /** false = single choice (radio), true = multiple choice (checkboxes). */
    multiple: boolean().notNull().default(false),
    required: boolean().notNull().default(false),
    minSelect: integer().notNull().default(0),
    /** null = no limit (multiple choice only). */
    maxSelect: integer(),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("menu_item_option_groups_item_idx").on(t.itemId, t.position)],
);

export const menuItemOptions = pgTable(
  "menu_item_options",
  {
    id: id(),
    groupId: uuid()
      .notNull()
      .references(() => menuItemOptionGroups.id, { onDelete: "cascade" }),
    name: jsonb().$type<LocalizedText>().notNull(),
    /** Added to the item price when chosen (0 or positive). */
    priceDeltaMillimes: integer().notNull().default(0),
    available: boolean().notNull().default(true),
    position: integer().notNull().default(0),
  },
  (t) => [index("menu_item_options_group_idx").on(t.groupId, t.position)],
);

export const menuItemTranslations = pgTable(
  "menu_item_translations",
  {
    itemId: uuid()
      .notNull()
      .references(() => menuItems.id, { onDelete: "cascade" }),
    locale: text().notNull(),
    name: text().notNull(),
    description: text(),
    /** Filled by AI translation and not edited by a human since (editor shows an "auto" badge). */
    machineTranslated: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.locale] })],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    plan: menuPlan().notNull(),
    billingCycle: billingCycle().notNull().default("monthly"),
    priceMillimes: integer().notNull().default(0),
    startsOn: date({ mode: "string" }).notNull(),
    endsOn: date({ mode: "string" }).notNull(),
    status: subscriptionStatus().notNull().default("active"),
    /** Free self-serve trial (no payment, no grace period). Cleared when converted to a paid subscription. */
    trial: boolean().notNull().default(false),
    lastRenewedAt: timestamp({ withTimezone: true }),
    renewedById: uuid().references(() => users.id, { onDelete: "set null" }),
    sourceOrderId: uuid().references(() => orders.id, { onDelete: "set null" }),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("subscriptions_restaurant_idx").on(t.restaurantId),
    index("subscriptions_ends_idx").on(t.endsOn),
  ],
);

/* -------------------------------------------------------------------------- */
/* Payments                                                                    */
/* -------------------------------------------------------------------------- */

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: uuid().references(() => orders.id, { onDelete: "cascade" }),
    subscriptionId: uuid().references(() => subscriptions.id, { onDelete: "set null" }),
    type: paymentType().notNull(),
    method: paymentMethod().notNull(),
    amountMillimes: integer().notNull(),
    status: paymentStatus().notNull().default("pending"),
    receiptUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    reference: text(),
    provider: text(),
    providerRef: text(),
    confirmedById: uuid().references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp({ withTimezone: true }),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payments_order_idx").on(t.orderId),
    index("payments_status_idx").on(t.status),
    index("payments_subscription_idx").on(t.subscriptionId),
  ],
);

/* -------------------------------------------------------------------------- */
/* Short links                                                                 */
/* -------------------------------------------------------------------------- */

export const shortLinks = pgTable(
  "short_links",
  {
    id: id(),
    code: text().notNull(),
    restaurantId: uuid().references(() => restaurants.id, { onDelete: "set null" }),
    kind: linkKind().notNull(),
    targetUrl: text().notNull(),
    label: text(),
    active: boolean().notNull().default(true),
    createdById: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    uniqueIndex("short_links_code_uq").on(t.code),
    index("short_links_restaurant_idx").on(t.restaurantId),
  ],
);

export const linkScans = pgTable(
  "link_scans",
  {
    id: id(),
    linkId: uuid()
      .notNull()
      .references(() => shortLinks.id, { onDelete: "cascade" }),
    scannedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    device: text(),
    os: text(),
    browser: text(),
    country: text(),
  },
  (t) => [index("link_scans_link_time_idx").on(t.linkId, t.scannedAt)],
);

/* -------------------------------------------------------------------------- */
/* Misc                                                                        */
/* -------------------------------------------------------------------------- */

export const settings = pgTable("settings", {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: updatedAt(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull().default(0),
  windowStart: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const notificationLog = pgTable(
  "notification_log",
  {
    id: id(),
    orderId: uuid().references(() => orders.id, { onDelete: "cascade" }),
    channel: text().notNull(),
    recipient: text().notNull(),
    template: text().notNull(),
    status: text().notNull(),
    error: text(),
    createdAt: createdAt(),
  },
  (t) => [index("notification_log_order_idx").on(t.orderId), index("notification_log_template_idx").on(t.template)],
);

/* -------------------------------------------------------------------------- */
/* Audit log (back-office changes)                                             */
/* -------------------------------------------------------------------------- */

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorId: uuid().references(() => users.id, { onDelete: "set null" }),
    action: text().notNull(),
    entityId: text(),
    /** Set for restaurant-scoped actions (orders, tabs, team); those stay out of the back-office journal. */
    restaurantId: uuid().references(() => restaurants.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt), index("audit_log_restaurant_idx").on(t.restaurantId, t.createdAt)],
);

/* -------------------------------------------------------------------------- */
/* AI usage (token accounting, so model costs can be watched)                  */
/* -------------------------------------------------------------------------- */

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    restaurantId: uuid().references(() => restaurants.id, { onDelete: "set null" }),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    /** What ran, e.g. "menu_translate" or "item_translate". */
    feature: text().notNull(),
    model: text().notNull(),
    requests: integer().notNull().default(0),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    /** Short outcome: "ok", "partial", "error:<code>". */
    status: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_restaurant_idx").on(t.restaurantId, t.createdAt), index("ai_usage_created_idx").on(t.createdAt)],
);

/* -------------------------------------------------------------------------- */
/* Templates (predefined by Bonna, or a user's own copy)                       */
/* -------------------------------------------------------------------------- */

export const templateKind = pgEnum("template_kind", ["menu", "qr", "link", "nfc", "theme"]);

export const templates = pgTable(
  "templates",
  {
    id: id(),
    kind: templateKind().notNull(),
    /** null = predefined (visible to everyone, staff-managed); else the owner's private copy. */
    ownerId: uuid().references(() => users.id, { onDelete: "cascade" }),
    /** Locale → name, e.g. { fr, ar, en }. */
    name: jsonb().$type<Record<string, string>>().notNull(),
    description: jsonb().$type<Record<string, string>>(),
    /** menu: { categories: [{ t, items: [{ t, priceMillimes, tags }] }] }; qr: { fg, bg, style, logo, sizeMm, bleedMm, marks }; link: { kind, label }; nfc: { chip, form, lock, … }. */
    data: jsonb().$type<Record<string, unknown>>().notNull(),
    /** Predefined template this one was copied from, if any. */
    sourceId: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("templates_kind_idx").on(t.kind, t.ownerId)],
);

/* -------------------------------------------------------------------------- */
/* Public menu sections: gallery and daily specials                            */
/* -------------------------------------------------------------------------- */

export const menuGallery = pgTable(
  "menu_gallery",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    uploadId: uuid()
      .notNull()
      .references(() => uploads.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("menu_gallery_restaurant_idx").on(t.restaurantId, t.position)],
);

export const menuSpecials = pgTable(
  "menu_specials",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    name: jsonb().$type<LocalizedText>().notNull(),
    description: jsonb().$type<LocalizedText>(),
    priceMillimes: integer(),
    photoUploadId: uuid().references(() => uploads.id, { onDelete: "set null" }),
    /** Weekdays it is served (mon…sun); empty = every day. */
    days: text().array().notNull().default(sql`ARRAY[]::text[]`),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("menu_specials_restaurant_idx").on(t.restaurantId, t.position)],
);

/* -------------------------------------------------------------------------- */
/* Orders v1: tables, tabs, orders, service requests                           */
/* -------------------------------------------------------------------------- */

export type RestaurantOrdering = {
  enabled: boolean;
  dineIn: boolean;
  takeaway: boolean;
  paused: boolean;
  requireAcceptance: boolean;
  prepMinutes: number;
  /** Self-service shop: customers collect at the counter and get a "ready" alert. */
  selfService: boolean;
  /** Automatic QR token rotation: off (manual only), daily, or weekly. */
  tokenRotation: "off" | "daily" | "weekly";
  /** When the QR tokens were last rotated (manually or by the schedule), ISO string. */
  tokenRotatedAt: string | null;
  /** Staff ticket printer paper: 58 mm / 80 mm thermal roll, or A4. */
  printPaper: "58" | "80" | "a4";
  /** Open the kitchen ticket print dialog when an order is accepted. */
  autoPrintKitchen: boolean;
  /** Show unit prices and the total on kitchen tickets (cashier tickets always show them). */
  kitchenTicketPrices: boolean;
  /** Email + push the owner when an order is still `pending` after this many minutes (0 = off). */
  alertAfterMinutes: number;
};

export const menuOrderKind = pgEnum("menu_order_kind", ["dine_in", "takeaway"]);
export const menuOrderStatus = pgEnum("menu_order_status", [
  "pending",
  "accepted",
  "rejected",
  "preparing",
  "ready",
  "served",
  "cancelled",
]);
export const tableSessionStatus = pgEnum("table_session_status", ["open", "closed"]);
export const tabPaymentMethod = pgEnum("tab_payment_method", ["cash", "card", "other", "auto"]);
export const serviceRequestKind = pgEnum("service_request_kind", ["waiter", "bill"]);
export const serviceRequestStatus = pgEnum("service_request_status", ["open", "done"]);

export const restaurantTables = pgTable(
  "restaurant_tables",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    label: text().notNull(),
    area: text(),
    /** Random, unguessable; encoded in the table QR. Never the label. */
    token: text().notNull(),
    active: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    uniqueIndex("restaurant_tables_token_uq").on(t.token),
    index("restaurant_tables_restaurant_idx").on(t.restaurantId, t.position),
  ],
);

export const tableSessions = pgTable(
  "table_sessions",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    tableId: uuid()
      .notNull()
      .references(() => restaurantTables.id, { onDelete: "cascade" }),
    status: tableSessionStatus().notNull().default("open"),
    openedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp({ withTimezone: true }),
    paymentMethod: tabPaymentMethod(),
    closedByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    // At most one open tab per table.
    uniqueIndex("table_sessions_one_open_uq").on(t.tableId).where(sql`status = 'open'`),
    index("table_sessions_restaurant_idx").on(t.restaurantId, t.status),
  ],
);

export const menuOrders = pgTable(
  "menu_orders",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    /** Per-restaurant counter, shown as "#42". */
    seq: integer().notNull(),
    kind: menuOrderKind().notNull(),
    tableId: uuid().references(() => restaurantTables.id, { onDelete: "set null" }),
    sessionId: uuid().references(() => tableSessions.id, { onDelete: "set null" }),
    status: menuOrderStatus().notNull().default("pending"),
    customerName: text(),
    customerPhone: text(),
    note: text(),
    locale: text().notNull(),
    totalMillimes: integer().notNull(),
    pickupAt: timestamp({ withTimezone: true }),
    rejectReason: text(),
    cancelReason: text(),
    /** Client-generated per submit; a repeated submit returns the same order. */
    idempotencyKey: text().notNull(),
    /** Team member (or owner) who entered the order on the board; null for diner orders. */
    createdByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    acceptedAt: timestamp({ withTimezone: true }),
    readyAt: timestamp({ withTimezone: true }),
    servedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("menu_orders_restaurant_seq_uq").on(t.restaurantId, t.seq),
    uniqueIndex("menu_orders_idempotency_uq").on(t.restaurantId, t.idempotencyKey),
    index("menu_orders_board_idx").on(t.restaurantId, t.status, t.createdAt),
    // Statistics: period range scans across all statuses.
    index("menu_orders_restaurant_created_idx").on(t.restaurantId, t.createdAt),
    index("menu_orders_session_idx").on(t.sessionId),
  ],
);

export const menuOrderItems = pgTable(
  "menu_order_items",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => menuOrders.id, { onDelete: "cascade" }),
    menuItemId: uuid().references(() => menuItems.id, { onDelete: "set null" }),
    /** Snapshot in the order's locale. */
    name: text().notNull(),
    /** Snapshot of the unit price at order time (item price + option deltas). */
    priceMillimes: integer().notNull(),
    quantity: integer().notNull(),
    note: text(),
    /** Chosen options, snapshot in the order's locale. */
    options: jsonb().$type<MenuOrderItemOption[]>().notNull().default([]),
  },
  (t) => [index("menu_order_items_order_idx").on(t.orderId)],
);

/** Short notes a customer adds to an order while it is active (staff see them on the board). */
export const menuOrderComments = pgTable(
  "menu_order_comments",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => menuOrders.id, { onDelete: "cascade" }),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("menu_order_comments_order_idx").on(t.orderId, t.createdAt)],
);

export const serviceRequests = pgTable(
  "service_requests",
  {
    id: id(),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    tableId: uuid()
      .notNull()
      .references(() => restaurantTables.id, { onDelete: "cascade" }),
    sessionId: uuid().references(() => tableSessions.id, { onDelete: "set null" }),
    kind: serviceRequestKind().notNull(),
    status: serviceRequestStatus().notNull().default("open"),
    createdAt: createdAt(),
    doneAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("service_requests_restaurant_idx").on(t.restaurantId, t.status, t.createdAt),
    index("service_requests_session_idx").on(t.sessionId),
  ],
);

/* -------------------------------------------------------------------------- */
/* Web push: staff board devices that opted in to order alerts                 */
/* -------------------------------------------------------------------------- */

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: uuid()
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    /** Push service URL; unique per browser install. */
    endpoint: text().notNull(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    /** UI locale of the device when it opted in (notification language). */
    locale: text().notNull().default("fr"),
    /** Board path opened when the notification is clicked (validated on save). */
    path: text().notNull(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("push_subscriptions_restaurant_endpoint_uq").on(t.restaurantId, t.endpoint),
    index("push_subscriptions_endpoint_idx").on(t.endpoint),
    index("push_subscriptions_user_idx").on(t.userId),
  ],
);
