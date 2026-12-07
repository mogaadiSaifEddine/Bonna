import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Per-order access token so clients can open their order, brief, proofs and
 * payment page straight from an email / WhatsApp link without signing in.
 * Unguessable (HMAC-SHA256), scoped to one order. Rotate BETTER_AUTH_SECRET
 * (or FILE_URL_SECRET) to revoke all links.
 */
export function orderToken(orderId: string): string {
  return createHmac("sha256", env().FILE_URL_SECRET ?? env().BETTER_AUTH_SECRET)
    .update(`order:${orderId}`)
    .digest("base64url")
    .slice(0, 32);
}

export function verifyOrderToken(orderId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const a = Buffer.from(orderToken(orderId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Relative tracking path, e.g. /suivi/<id>?t=<token> (prefix locale yourself if needed). */
export function trackingPath(orderId: string, sub = "") {
  return `/suivi/${orderId}${sub}?t=${orderToken(orderId)}`;
}
