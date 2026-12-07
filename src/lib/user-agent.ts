/** Coarse, privacy-friendly UA classification for scan stats (no fingerprinting). */
export type ParsedUA = { device: "mobile" | "tablet" | "desktop" | "bot"; os: string; browser: string };

export function parseUserAgent(ua: string | null | undefined): ParsedUA {
  const s = ua ?? "";
  const bot = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|curl|wget|python|headless/i.test(s);
  const tablet = /ipad|tablet|(android(?!.*mobile))|kindle|silk/i.test(s);
  const mobile = /mobi|iphone|ipod|android.*mobile|windows phone/i.test(s);
  const device = bot ? "bot" : tablet ? "tablet" : mobile ? "mobile" : "desktop";

  const os = /windows phone/i.test(s) ? "Windows Phone"
    : /iphone|ipad|ipod/i.test(s) ? "iOS"
    : /android/i.test(s) ? "Android"
    : /windows/i.test(s) ? "Windows"
    : /mac os x|macintosh/i.test(s) ? "macOS"
    : /cros/i.test(s) ? "ChromeOS"
    : /linux/i.test(s) ? "Linux"
    : "Other";

  const browser = /edg\//i.test(s) ? "Edge"
    : /samsungbrowser/i.test(s) ? "Samsung Internet"
    : /opr\/|opera/i.test(s) ? "Opera"
    : /fbav|fban|instagram/i.test(s) ? "In-app"
    : /firefox|fxios/i.test(s) ? "Firefox"
    : /chrome|crios/i.test(s) ? "Chrome"
    : /safari/i.test(s) ? "Safari"
    : "Other";

  return { device, os, browser };
}
