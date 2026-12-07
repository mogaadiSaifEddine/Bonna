import { describe, expect, it } from "vitest";
import { CODE_RE, defaultTarget, googleReviewUrl, ndefUriBytes, nfcFit, qrColorsOk, randomCode, wifiPayload } from "./links";
import { parseUserAgent } from "./user-agent";

describe("links", () => {
  it("generates readable codes", () => {
    const c = randomCode(6);
    expect(c).toHaveLength(6);
    expect(c).toMatch(CODE_RE);
    expect(c).not.toMatch(/[01lio]/);
  });

  it("builds review and wifi payloads", () => {
    expect(googleReviewUrl("ChIJ abc")).toBe("https://search.google.com/local/writereview?placeid=ChIJ%20abc");
    expect(wifiPayload("Café;Net", "p:ss", "WPA")).toBe("WIFI:T:WPA;S:Café\\;Net;P:p\\:ss;;");
    expect(wifiPayload("Open", null, "WPA")).toBe("WIFI:T:nopass;S:Open;;");
  });

  it("derives default targets per kind", () => {
    const r = { slug: "dar", googlePlaceId: "PID", socials: { instagram: "https://instagram.com/dar" } };
    expect(defaultTarget("menu", r, "https://bonna.tn", "x")).toBe("https://bonna.tn/m/dar");
    expect(defaultTarget("review", r, "https://bonna.tn", "x")).toContain("placeid=PID");
    expect(defaultTarget("wifi", r, "https://bonna.tn", "dar-wifi")).toBe("https://bonna.tn/wifi/dar-wifi");
    expect(defaultTarget("instagram", r, "https://bonna.tn", "x")).toBe("https://instagram.com/dar");
    expect(defaultTarget("review", { slug: "x" }, "https://bonna.tn", "x")).toBeNull();
  });

  it("computes NDEF size with prefix compression", () => {
    // "https://" → 1 byte; "bonna.tn/r/abc123" = 17 bytes → payload 18, record 22, total 25
    expect(ndefUriBytes("https://bonna.tn/r/abc123")).toBe(25);
    expect(nfcFit("https://bonna.tn/r/abc123")).toMatchObject({ fitsNtag213: true, tag: "NTAG213" });
    expect(nfcFit(`https://example.com/${"a".repeat(200)}`).tag).toBe("NTAG215");
  });

  it("checks QR colors", () => {
    expect(qrColorsOk("#000000", "#ffffff")).toBe(true);
    expect(qrColorsOk("#ffffff", "#000000")).toBe(false); // inverted codes fail on many scanners
    expect(qrColorsOk("#999999", "#ffffff")).toBe(false);
  });
});

describe("user agent", () => {
  it("classifies devices without fingerprinting", () => {
    expect(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1"))
      .toEqual({ device: "mobile", os: "iOS", browser: "Safari" });
    expect(parseUserAgent("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 SamsungBrowser/23.0"))
      .toEqual({ device: "mobile", os: "Android", browser: "Samsung Internet" });
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 Edg/120.0").browser).toBe("Edge");
    expect(parseUserAgent("WhatsApp/2.23.20").device).toBe("bot");
    expect(parseUserAgent(null).os).toBe("Other");
  });
});
