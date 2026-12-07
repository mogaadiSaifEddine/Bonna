import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { env } from "@/lib/env";

/** Client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export function ipFrom(h: Headers): string {
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
}

/** Salted, truncated hash so raw IPs are never stored. */
export function hashIp(ip: string): string {
  return createHash("sha256").update(`${ip}:${env().BETTER_AUTH_SECRET}`).digest("base64url").slice(0, 22);
}

/**
 * Fixed-window rate limiter backed by Postgres (one upsert per hit).
 * Returns { ok: false } once `limit` hits occurred in the current window.
 */
export async function rateLimit(bucket: string, id: string, limit: number, windowSeconds: number) {
  const key = `${bucket}:${id}`;
  const res = await db.execute<{ count: number }>(sql`
    INSERT INTO rate_limits (key, count, window_start) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds})
                   THEN 1 ELSE rate_limits.count + 1 END,
      window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds})
                   THEN now() ELSE rate_limits.window_start END
    RETURNING count`);
  const count = Number(res.rows[0]?.count ?? 1);
  return { ok: count <= limit, count, limit };
}

/** Convenience for server actions: rate-limit by the caller's hashed IP. */
export async function rateLimitAction(bucket: string, limit: number, windowSeconds: number) {
  const h = await headers();
  return rateLimit(bucket, hashIp(ipFrom(h)), limit, windowSeconds);
}
