import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { SETTINGS_DEFAULTS, type SettingsKey, type SettingsShape } from "@/lib/settings-defaults";

export async function getSettings(): Promise<SettingsShape> {
  const rows = await db.select().from(settings);
  const out = structuredClone(SETTINGS_DEFAULTS) as SettingsShape;
  for (const r of rows) {
    if (r.key in out) (out as Record<string, unknown>)[r.key] = r.value;
  }
  return out;
}

export async function getSetting<K extends SettingsKey>(key: K): Promise<SettingsShape[K]> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  const fallback = SETTINGS_DEFAULTS[key] as SettingsShape[K];
  const value = row?.value;
  if (value === undefined || value === null) return fallback;
  // The jsonb driver round-trips numeric strings ("21600000000") as numbers: keep string settings strings.
  if (typeof fallback === "string" && typeof value !== "string") return String(value) as SettingsShape[K];
  return value as SettingsShape[K];
}

export async function setSetting<K extends SettingsKey>(key: K, value: SettingsShape[K]) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}
