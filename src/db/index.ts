import "server-only";
import { createDb, type Database } from "./client";

declare global {
  var __bonnaDb: Database | undefined;
}

/** Shared Drizzle instance (cached on globalThis to survive dev HMR). */
export const db: Database = globalThis.__bonnaDb ?? createDb(process.env.DATABASE_URL);
if (process.env.NODE_ENV !== "production") globalThis.__bonnaDb = db;

export * as schema from "./schema";
