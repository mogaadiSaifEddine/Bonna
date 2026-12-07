/**
 * Create or promote an admin account (works against whatever DATABASE_URL points to).
 *   pnpm tsx scripts/make-admin.ts you@example.com ["Full Name" password]
 * Existing user: role becomes admin, password untouched. New user: name and password (8+ chars) required.
 */
import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { closeDb, createDb } from "../src/db/client";
import * as s from "../src/db/schema";

const db = createDb(process.env.DATABASE_URL);

async function main() {
  const [rawEmail, name, password] = process.argv.slice(2);
  if (!rawEmail) throw new Error('Usage: make-admin.ts <email> ["Full Name" <password>]');
  const email = rawEmail.toLowerCase();
  const [existing] = await db.select().from(s.users).where(eq(s.users.email, email)).limit(1);
  if (existing) {
    await db.update(s.users).set({ role: "admin" }).where(eq(s.users.id, existing.id));
    console.log(`Promoted ${email} to admin.`);
    return;
  }
  if (!name || !password || password.length < 8) throw new Error("New user: provide a name and a password of at least 8 characters.");
  const [u] = await db.insert(s.users).values({ name, email, role: "admin", emailVerified: true }).returning();
  await db.insert(s.accounts).values({ userId: u.id, accountId: u.id, providerId: "credential", password: await hashPassword(password) });
  console.log(`Created admin ${email}.`);
}
main().then(() => closeDb(db), (e) => { console.error(e.message); process.exit(1); });
