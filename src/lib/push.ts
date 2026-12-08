/** Web push helpers shared by the server sender and the board (pure, unit tested). */

export type PushConfig = { publicKey: string; privateKey: string; subject: string };

/** VAPID config from env, or null when push is not configured (feature silently off). */
export function pushConfigFrom(env: { VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string }): PushConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  if (!/^(mailto:|https:\/\/)/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

/** Push services answer 404 / 410 when a subscription is gone for good: it must be deleted. */
export const isExpiredPushStatus = (statusCode: number | undefined) => statusCode === 404 || statusCode === 410;

export type PushOutcome = { endpoint: string; ok: true } | { endpoint: string; ok: false; statusCode?: number };

/** Counts results and lists the endpoints to delete (expired), once each. */
export function summarizePushOutcomes(outcomes: PushOutcome[]) {
  const expired = new Set<string>();
  let sent = 0;
  let failed = 0;
  for (const o of outcomes) {
    if (o.ok) sent++;
    else if (isExpiredPushStatus(o.statusCode)) expired.add(o.endpoint);
    else failed++;
  }
  return { sent, failed, expired: [...expired] };
}

/**
 * The board page a notification opens. Only the restaurant's own orders board is accepted
 * (owner `/compte/...` or staff `/admin/...`, optional locale prefix), so a stored path can't point elsewhere.
 */
export function isBoardPath(path: string, restaurantId: string) {
  const m =
    /^(?:\/(?:ar|en|fr))?\/(?:compte|admin)\/restaurants\/([0-9a-f-]{36})\/commandes$/i.exec(path) ??
    // Team members' (waiter / manager) board.
    /^(?:\/(?:ar|en|fr))?\/compte\/service\/([0-9a-f-]{36})$/i.exec(path);
  return !!m && m[1].toLowerCase() === restaurantId.toLowerCase();
}

/** Locale encoded in a board path ("/en/compte/..." → "en"); French has no prefix. */
export function localeOfPath(path: string): "fr" | "ar" | "en" {
  const m = /^\/(ar|en|fr)\//.exec(path);
  return (m?.[1] as "ar" | "en" | "fr" | undefined) ?? "fr";
}

/** Base64url VAPID public key → bytes for `pushManager.subscribe`. */
export function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Payload read by public/board-sw.js. */
export type PushPayload = { title: string; body: string; url: string; tag: string; renotify?: boolean };

/** Orders board path for a UI locale ("fr" has no prefix) and area (owner `compte` / staff `admin`). */
export function boardPath(locale: string, area: "compte" | "admin", restaurantId: string) {
  return `${locale === "ar" || locale === "en" ? `/${locale}` : ""}/${area}/restaurants/${restaurantId}/commandes`;
}

/** Restaurant section of a board path: the installed app's scope ("…/restaurants/<id>/"). */
export const boardScope = (path: string) => (/commandes$/.test(path) ? path.replace(/commandes$/, "") : `${path}/`);
