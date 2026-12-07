/** Inserts the predefined templates that are missing (matched by French name). Safe to re-run: pnpm db:templates */
import "dotenv/config";
import { and, eq, isNull, sql } from "drizzle-orm";
import { closeDb, createDb } from "../src/db/client";
import { templates } from "../src/db/schema";
import { MENU_PRESETS, QR_PRESETS } from "../src/lib/template-presets";

const db = createDb(process.env.DATABASE_URL);
const all = [
  ...MENU_PRESETS.map((p) => ({ kind: "menu" as const, name: p.name, description: p.description, data: p.data })),
  ...QR_PRESETS.map((p) => ({ kind: "qr" as const, name: p.name, description: null, data: p.data })),
];
async function main() {
  let added = 0;
  for (const p of all) {
    const [hit] = await db
      .select({ id: templates.id })
      .from(templates)
      .where(and(eq(templates.kind, p.kind), isNull(templates.ownerId), isNull(templates.deletedAt), sql`${templates.name}->>'fr' = ${p.name.fr}`))
      .limit(1);
    if (hit) continue;
    await db.insert(templates).values({ kind: p.kind, ownerId: null, name: p.name, description: p.description, data: p.data });
    added++;
  }
  console.log(`templates: ${added} added, ${all.length - added} already present`);
  await closeDb(db);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
