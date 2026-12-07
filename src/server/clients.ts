import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";

export async function getClientForUser(userId: string) {
  const [row] = await db.select().from(clients).where(eq(clients.userId, userId)).limit(1);
  return row ?? null;
}
