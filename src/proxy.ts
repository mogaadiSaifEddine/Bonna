import { getSessionCookie } from "better-auth/cookies";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);
const PROTECTED = /^\/(?:(?:ar|en|fr)\/)?(compte|admin)(?:\/|$)/;

/**
 * Locale routing + optimistic auth redirect. Real authorization happens in
 * every page / server action (see src/lib/auth/session.ts).
 */
export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PROTECTED.test(pathname) && !getSessionCookie(request)) {
    const locale = pathname.match(/^\/(ar|en)(?:\/|$)/)?.[1];
    const url = request.nextUrl.clone();
    url.pathname = `${locale ? `/${locale}` : ""}/connexion`;
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return intl(request);
}

export const config = {
  // Skip API, short links, public menus, Wi-Fi pages, Next internals and files.
  matcher: ["/((?!api|r/|m/|wifi/|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
