import { describe, expect, it } from "vitest";
import { boardPath, boardScope, isBoardPath, isExpiredPushStatus, localeOfPath, pushConfigFrom, summarizePushOutcomes, urlBase64ToUint8Array } from "@/lib/push";

const R = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

describe("push subscription cleanup", () => {
  it("treats only 404 and 410 as expired", () => {
    expect(isExpiredPushStatus(404)).toBe(true);
    expect(isExpiredPushStatus(410)).toBe(true);
    for (const code of [undefined, 400, 401, 403, 413, 429, 500, 503]) expect(isExpiredPushStatus(code)).toBe(false);
  });

  it("lists expired endpoints once and counts sent / failed", () => {
    const s = summarizePushOutcomes([
      { endpoint: "https://push/a", ok: true },
      { endpoint: "https://push/b", ok: false, statusCode: 410 },
      { endpoint: "https://push/b", ok: false, statusCode: 404 },
      { endpoint: "https://push/c", ok: false, statusCode: 404 },
      { endpoint: "https://push/d", ok: false, statusCode: 429 },
      { endpoint: "https://push/e", ok: false },
    ]);
    expect(s).toEqual({ sent: 1, failed: 2, expired: ["https://push/b", "https://push/c"] });
  });

  it("keeps everything when nothing expired", () => {
    expect(summarizePushOutcomes([{ endpoint: "x", ok: false, statusCode: 500 }]).expired).toEqual([]);
  });
});

describe("push config", () => {
  it("is null unless all three VAPID values are set with a valid subject", () => {
    expect(pushConfigFrom({})).toBeNull();
    expect(pushConfigFrom({ VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv" })).toBeNull();
    expect(pushConfigFrom({ VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "me@x.tn" })).toBeNull();
    expect(pushConfigFrom({ VAPID_PUBLIC_KEY: " pub ", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "mailto:me@x.tn" })).toEqual({
      publicKey: "pub",
      privateKey: "priv",
      subject: "mailto:me@x.tn",
    });
  });
});

describe("board paths", () => {
  it("builds owner / staff paths with the locale prefix", () => {
    expect(boardPath("fr", "compte", R)).toBe(`/compte/restaurants/${R}/commandes`);
    expect(boardPath("ar", "admin", R)).toBe(`/ar/admin/restaurants/${R}/commandes`);
    expect(boardScope(boardPath("en", "compte", R))).toBe(`/en/compte/restaurants/${R}/`);
  });

  it("accepts only this restaurant's board", () => {
    expect(isBoardPath(boardPath("en", "compte", R), R)).toBe(true);
    expect(isBoardPath(boardPath("fr", "admin", R), R)).toBe(true);
    expect(isBoardPath(boardPath("fr", "compte", "00000000-0000-4000-8000-000000000000"), R)).toBe(false);
    expect(isBoardPath(`https://evil.example/compte/restaurants/${R}/commandes`, R)).toBe(false);
    expect(isBoardPath(`//evil.example/compte/restaurants/${R}/commandes`, R)).toBe(false);
    expect(isBoardPath(`/compte/restaurants/${R}/commandes/../x`, R)).toBe(false);
  });

  it("reads the locale from the path", () => {
    expect(localeOfPath(`/ar/compte/restaurants/${R}/commandes`)).toBe("ar");
    expect(localeOfPath(`/compte/restaurants/${R}/commandes`)).toBe("fr");
  });
});

describe("urlBase64ToUint8Array", () => {
  it("decodes base64url without padding", () => {
    expect([...urlBase64ToUint8Array("-_8")]).toEqual([0xfb, 0xff]);
    expect([...urlBase64ToUint8Array("AQID")]).toEqual([1, 2, 3]);
  });
});
