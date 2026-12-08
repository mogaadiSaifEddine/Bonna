/** Only same-site relative redirects after sign-in or sign-up; anything else goes to the account page. */
export function safeNext(next: string | null, fallback = "/compte") {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
