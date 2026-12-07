/**
 * Applies drizzle-kit generated SQL migrations (src/db/migrations).
 * Uses Neon over WebSockets (port 443), so it works on Vercel, CI and networks
 * without port 5432 egress; uses node-postgres for local databases.
 *
 *   pnpm db:generate   # create a migration from src/db/schema.ts
 *   pnpm db:migrate    # apply pending migrations (DATABASE_URL_UNPOOLED)
 */
import "dotenv/config";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { closeDb, createDb, driverFor } from "../src/db/client";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is required");
  const db = createDb(url);
  const migrationsFolder = "./src/db/migrations";
  const driver = driverFor(url);
  console.log(`Applying migrations with ${driver}…`);
  if (driver === "pg") await migratePg(db, { migrationsFolder });
  else await migrateNeon(db as never, { migrationsFolder });
  console.log("Migrations applied.");
  await closeDb(db);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
