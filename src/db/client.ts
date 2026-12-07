import { Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema> & { $client: { end: () => Promise<void> } };

/**
 * "pg" (node-postgres) for a local Postgres (dev / CI / tests) or DB_DRIVER=pg,
 * otherwise "neon" (WebSocket pool over 443 — supports interactive transactions).
 */
export function driverFor(url: string): "pg" | "neon" {
  if (process.env.DB_DRIVER === "pg" || process.env.DB_DRIVER === "neon") return process.env.DB_DRIVER;
  return /@(localhost|127\.0\.0\.1|\[::1\]|postgres)(:\d+)?\//.test(url) ? "pg" : "neon";
}

export function createDb(url: string | undefined): Database {
  if (!url) throw new Error("DATABASE_URL is not set");
  if (driverFor(url) === "pg") {
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    return drizzlePg(pool, { schema, casing: "snake_case" });
  }
  const pool = new NeonPool({ connectionString: url });
  // Same query-builder API; typed as node-postgres for a single Database type.
  return drizzleNeon(pool, { schema, casing: "snake_case" }) as unknown as Database;
}

export async function closeDb(db: Database) {
  await db.$client.end();
}
