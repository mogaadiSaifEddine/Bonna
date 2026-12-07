"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { restaurants } from "@/db/schema";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { menuThemeSchema, themeContrastIssues } from "@/lib/menu-theme";
import { restaurantEditAccess, revalidatePublicMenu } from "@/server/menus";

export type DesignResult = { ok: true } | { ok: false; error: string };

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const input = z.object({ restaurantId: z.uuid(), primaryColor: hex, accentColor: hex, theme: menuThemeSchema });

/** Saves the public menu's look: brand colours + fonts, layout and announcement. */
export async function saveMenuDesign(raw: unknown): Promise<DesignResult> {
  try {
    const parsed = input.safeParse(raw);
    if (!parsed.success) return { ok: false, error: `validation:${parsed.error.issues[0]?.path.join(".")}` };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "unauthenticated" };
    const { restaurant } = await restaurantEditAccess(user, parsed.data.restaurantId);
    const issues = themeContrastIssues(parsed.data.theme, parsed.data.primaryColor);
    if (issues.length) return { ok: false, error: `contrast:${issues[0]}` };
    // Drop empty announcement languages so the stored value stays small.
    const announcement = Object.fromEntries(Object.entries(parsed.data.theme.announcement).filter(([, v]) => v && v.length > 0));
    await db
      .update(restaurants)
      .set({ primaryColor: parsed.data.primaryColor, accentColor: parsed.data.accentColor, menuTheme: { ...parsed.data.theme, announcement } })
      .where(eq(restaurants.id, restaurant.id));
    revalidatePublicMenu(restaurant.slug);
    revalidatePath("/[locale]/admin/restaurants", "layout");
    revalidatePath("/[locale]/compte", "layout");
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code };
    throw e;
  }
}
