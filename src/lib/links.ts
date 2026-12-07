/** Short links, QR / NFC helpers (pure). */

export const LINK_KINDS = ["menu", "review", "wifi", "instagram", "facebook", "tiktok", "url"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const CODE_RE = /^[a-z0-9][a-z0-9-]{2,39}$/;
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i

export function randomCode(length = 6, rand: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(rand() * ALPHABET.length)];
  return out;
}

/**
 * Google review link from a Place ID. Everyone gets the same link straight to
 * Google: no "happy customers only" filtering (review gating is prohibited).
 */
export function googleReviewUrl(placeId: string): string {
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId.trim())}`;
}

/** Wi-Fi join payload understood by iOS/Android cameras. */
export function wifiPayload(ssid: string, password: string | null | undefined, security: string | null | undefined): string {
  const esc = (v: string) => v.replace(/([\;,:"])/g, "\\$1");
  const t = security === "nopass" || !password ? "nopass" : security === "WEP" ? "WEP" : "WPA";
  return `WIFI:T:${t};S:${esc(ssid)};${t === "nopass" ? "" : `P:${esc(password!)};`};`;
}

/** Default target for a new link of this kind. */
export function defaultTarget(
  kind: LinkKind,
  r: { slug: string; googlePlaceId?: string | null; socials?: Partial<Record<string, string>> | null },
  appUrl: string,
  code: string,
): string | null {
  switch (kind) {
    case "menu": return `${appUrl}/m/${r.slug}`;
    case "review": return r.googlePlaceId ? googleReviewUrl(r.googlePlaceId) : null;
    case "wifi": return `${appUrl}/wifi/${code}`;
    case "instagram": case "facebook": case "tiktok": return r.socials?.[kind] ?? null;
    case "url": return null;
  }
}

/* -------------------------------- NFC ---------------------------------- */

/** NDEF URI prefix codes (NFC Forum URI RTD) — longest first. */
const URI_PREFIXES: [string, number][] = [
  ["https://www.", 0x02],
  ["http://www.", 0x01],
  ["https://", 0x04],
  ["http://", 0x03],
];

export const NFC_TAGS = { NTAG213: 144, NTAG215: 504, NTAG216: 888 } as const;

/**
 * Bytes an NDEF message with one URI record uses on a Type 2 tag:
 * TLV (T + L) + record header (flags, type len, payload len, type "U") +
 * prefix code + URI remainder + terminator TLV.
 */
export function ndefUriBytes(url: string): number {
  const prefix = URI_PREFIXES.find(([p]) => url.startsWith(p));
  const rest = new TextEncoder().encode(prefix ? url.slice(prefix[0].length) : url).length;
  const payload = 1 + rest;
  const record = 4 + payload; // short record (payload ≤ 255)
  const tlvLen = record > 254 ? 3 : 1;
  return 1 + tlvLen + record + 1;
}

export function nfcFit(url: string) {
  const bytes = ndefUriBytes(url);
  const tag = (Object.keys(NFC_TAGS) as (keyof typeof NFC_TAGS)[]).find((t) => bytes <= NFC_TAGS[t]) ?? null;
  return { bytes, tag, fitsNtag213: bytes <= NFC_TAGS.NTAG213 };
}

export const QR_STYLES = ["square", "dots", "rounded"] as const;
export type QrStyle = (typeof QR_STYLES)[number];

/* ---------------------------- QR contrast ------------------------------ */

function luminance(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Scanners need dark modules on a light background with enough contrast. */
export function qrColorsOk(fg: string, bg: string) {
  return luminance(fg) < luminance(bg) && contrastRatio(fg, bg) >= 4;
}
