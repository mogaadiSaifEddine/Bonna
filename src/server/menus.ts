import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  clients, menuCategories, menuCategoryTranslations, menuItems, menuItemTranslations, menus, restaurants, subscriptions, users,
} from "@/db/schema";
import { menuLocales } from "@/i18n/routing";
import { AuthError, isStaff, type SessionUser } from "@/lib/auth/session";
import { listGallery, listSpecials } from "@/server/menu-content";
import { loadOptionGroups } from "@/server/menu-options";
import type { OptionGroupDef } from "@/lib/menu-options";
import { canSelfEdit, type MenuPlan } from "@/lib/menu-plans";
import { isOnline, subscriptionState, todayInTunis, type SubscriptionState } from "@/lib/subscription";

export type Restaurant = typeof restaurants.$inferSelect;
export type Menu = typeof menus.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;

/** The subscription that currently matters: latest-ending non-cancelled one, else latest. */
export async function currentSubscription(restaurantId: string): Promise<Subscription | null> {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurantId))
    .orderBy(desc(subscriptions.endsOn));
  return rows.find((r) => r.status === "active") ?? rows[0] ?? null;
}

export function subState(sub: Subscription | null, today = todayInTunis()): SubscriptionState {
  return sub ? subscriptionState(sub, today) : "expired";
}

export async function getRestaurant(id: string) {
  const [r] = await db.select().from(restaurants).where(and(eq(restaurants.id, id), isNull(restaurants.deletedAt))).limit(1);
  return r ?? null;
}

/** Creates the menu row on first access. */
export async function ensureMenu(restaurantId: string): Promise<Menu> {
  const [existing] = await db.select().from(menus).where(eq(menus.restaurantId, restaurantId)).limit(1);
  if (existing) return existing;
  const [created] = await db.insert(menus).values({ restaurantId }).onConflictDoNothing().returning();
  return created ?? (await db.select().from(menus).where(eq(menus.restaurantId, restaurantId)).limit(1))[0];
}

export type EditAccess = {
  restaurant: Restaurant;
  subscription: Subscription | null;
  plan: MenuPlan;
  staff: boolean;
};

/**
 * Server-side authorization for restaurant/menu edits:
 * staff always; the owning client only with a running self-edit plan.
 */
export async function restaurantEditAccess(user: SessionUser, restaurantId: string): Promise<EditAccess> {
  const restaurant = await getRestaurant(restaurantId);
  if (!restaurant) throw new AuthError("forbidden");
  const subscription = await currentSubscription(restaurantId);
  const plan: MenuPlan = subscription?.plan ?? "basic";
  if (isStaff(user)) return { restaurant, subscription, plan, staff: true };
  const [owner] = await db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, restaurant.clientId)).limit(1);
  if (owner?.userId !== user.id) throw new AuthError("forbidden");
  if (!canSelfEdit(subscription?.plan) || !isOnline(subState(subscription))) throw new AuthError("forbidden");
  return { restaurant, subscription, plan, staff: false };
}

/** Read access (owner or staff), for pages that show a read-only view to basic plans. */
export async function restaurantViewAccess(user: SessionUser, restaurantId: string) {
  const restaurant = await getRestaurant(restaurantId);
  if (!restaurant) return null;
  if (isStaff(user)) return restaurant;
  const [owner] = await db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, restaurant.clientId)).limit(1);
  return owner?.userId === user.id ? restaurant : null;
}

export async function listRestaurantsForClientUser(userId: string) {
  return db
    .select({ id: restaurants.id, name: restaurants.name, slug: restaurants.slug })
    .from(restaurants)
    .innerJoin(clients, eq(clients.id, restaurants.clientId))
    .where(and(eq(clients.userId, userId), isNull(restaurants.deletedAt)))
    .orderBy(asc(restaurants.name));
}

export async function listRestaurantsAdmin() {
  const rows = await db
    .select({ r: restaurants, ownerName: users.name, ownerEmail: users.email })
    .from(restaurants)
    .innerJoin(clients, eq(clients.id, restaurants.clientId))
    .innerJoin(users, eq(users.id, clients.userId))
    .where(isNull(restaurants.deletedAt))
    .orderBy(asc(restaurants.name));
  const subs = rows.length
    ? await db.select().from(subscriptions).where(inArray(subscriptions.restaurantId, rows.map((r) => r.r.id))).orderBy(desc(subscriptions.endsOn))
    : [];
  return rows.map((row) => {
    const mine = subs.filter((s) => s.restaurantId === row.r.id);
    const sub = mine.find((s) => s.status === "active") ?? mine[0] ?? null;
    return { ...row, subscription: sub, state: subState(sub) };
  });
}

/* ------------------------------ menu tree ------------------------------- */

export type Translations = Record<string, { name: string; description: string | null; /** machine-translated, not yet edited */ auto?: boolean }>;
export type EditorItem = {
  id: string;
  categoryId: string;
  position: number;
  priceMillimes: number | null;
  priceLunchMillimes: number | null;
  priceDinnerMillimes: number | null;
  photoUploadId: string | null;
  tags: string[];
  allergens: string[];
  suggestedItemIds: string[];
  optionGroups: OptionGroupDef[];
  available: boolean;
  unavailableUntil: string | null;
  t: Translations;
};
export type EditorCategory = { id: string; position: number; active: boolean; suggestDefault: boolean; t: Translations; items: EditorItem[] };

export async function getMenuTree(menuId: string, opts: { publicOnly?: boolean } = {}): Promise<EditorCategory[]> {
  const cats = await db
    .select()
    .from(menuCategories)
    .where(opts.publicOnly ? and(eq(menuCategories.menuId, menuId), eq(menuCategories.active, true)) : eq(menuCategories.menuId, menuId))
    .orderBy(asc(menuCategories.position), asc(menuCategories.createdAt));
  if (cats.length === 0) return [];
  const catIds = cats.map((c) => c.id);
  const [catT, items] = await Promise.all([
    db.select().from(menuCategoryTranslations).where(inArray(menuCategoryTranslations.categoryId, catIds)),
    db
      .select()
      .from(menuItems)
      .where(and(inArray(menuItems.categoryId, catIds), isNull(menuItems.deletedAt)))
      .orderBy(asc(menuItems.position), asc(menuItems.createdAt)),
  ]);
  const [itemT, groups] = items.length
    ? await Promise.all([
        db.select().from(menuItemTranslations).where(inArray(menuItemTranslations.itemId, items.map((i) => i.id))),
        loadOptionGroups(items.map((i) => i.id)),
      ])
    : [[], new Map<string, OptionGroupDef[]>()];
  const tr = <T extends { locale: string; name: string; description: string | null; machineTranslated: boolean }>(rows: T[]): Translations =>
    Object.fromEntries(rows.map((r) => [r.locale, r.machineTranslated ? { name: r.name, description: r.description, auto: true } : { name: r.name, description: r.description }]));

  return cats.map((c) => ({
    id: c.id,
    position: c.position,
    active: c.active,
    suggestDefault: c.suggestDefault,
    t: tr(catT.filter((x) => x.categoryId === c.id)),
    items: items
      .filter((i) => i.categoryId === c.id)
      .map((i) => ({
        id: i.id,
        categoryId: i.categoryId,
        position: i.position,
        priceMillimes: i.priceMillimes,
        priceLunchMillimes: i.priceLunchMillimes,
        priceDinnerMillimes: i.priceDinnerMillimes,
        photoUploadId: i.photoUploadId,
        tags: i.tags,
        allergens: i.allergens,
        suggestedItemIds: i.suggestedItemIds,
        optionGroups: groups.get(i.id) ?? [],
        available: i.available,
        unavailableUntil: i.unavailableUntil?.toISOString() ?? null,
        t: tr(itemT.filter((x) => x.itemId === i.id)),
      })),
  }));
}

/** Everything the public page needs, or null when the slug is unknown. */
export async function getPublicMenu(slug: string) {
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(and(eq(restaurants.slug, slug), isNull(restaurants.deletedAt)))
    .limit(1);
  if (!restaurant) return null;
  const [menu] = await db.select().from(menus).where(eq(menus.restaurantId, restaurant.id)).limit(1);
  const subscription = await currentSubscription(restaurant.id);
  const state = subState(subscription);
  const online = !!menu && menu.published && isOnline(state);
  const categories = online && menu ? await getMenuTree(menu.id, { publicOnly: true }) : [];
  const [specials, gallery] = online ? await Promise.all([listSpecials(restaurant.id, { activeOnly: true }), listGallery(restaurant.id)]) : [[], []];
  return { restaurant, menu: menu ?? null, plan: (subscription?.plan ?? "basic") as MenuPlan, state, online, categories, specials, gallery };
}

/** Slugs to pre-render at build time. */
export async function listPublishedSlugs() {
  const rows = await db
    .select({ slug: restaurants.slug, languages: menus.languages })
    .from(restaurants)
    .innerJoin(menus, eq(menus.restaurantId, restaurants.id))
    .where(and(isNull(restaurants.deletedAt), eq(menus.published, true)));
  return rows;
}

/** Invalidates the statically generated public menu in every language. */
export function revalidatePublicMenu(slug: string) {
  revalidatePath(`/m/${slug}`);
  for (const l of menuLocales) revalidatePath(`/m/${slug}/${l}`);
}
