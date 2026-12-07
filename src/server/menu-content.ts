import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { menuGallery, menuSpecials } from "@/db/schema";

export type Special = typeof menuSpecials.$inferSelect;
export type GalleryImage = typeof menuGallery.$inferSelect;

export const listSpecials = (restaurantId: string, opts: { activeOnly?: boolean } = {}) =>
  db
    .select()
    .from(menuSpecials)
    .where(opts.activeOnly ? and(eq(menuSpecials.restaurantId, restaurantId), eq(menuSpecials.active, true)) : eq(menuSpecials.restaurantId, restaurantId))
    .orderBy(asc(menuSpecials.position), asc(menuSpecials.createdAt));

export const listGallery = (restaurantId: string) =>
  db.select().from(menuGallery).where(eq(menuGallery.restaurantId, restaurantId)).orderBy(asc(menuGallery.position), asc(menuGallery.createdAt));
