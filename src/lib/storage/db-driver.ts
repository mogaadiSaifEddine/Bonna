import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { fileBlobs } from "@/db/schema";
import type { StorageDriver } from "./index";

export const dbStorage: StorageDriver = {
  async put(key, data, contentType) {
    await db
      .insert(fileBlobs)
      .values({ key, data, contentType, sizeBytes: data.length })
      .onConflictDoUpdate({ target: fileBlobs.key, set: { data, contentType, sizeBytes: data.length } });
  },
  async get(key) {
    const [row] = await db
      .select({ data: fileBlobs.data, contentType: fileBlobs.contentType })
      .from(fileBlobs)
      .where(eq(fileBlobs.key, key))
      .limit(1);
    return row ?? null;
  },
  async delete(key) {
    await db.delete(fileBlobs).where(eq(fileBlobs.key, key));
  },
};
