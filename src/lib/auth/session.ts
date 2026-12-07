import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { auth } from "./index";

export type Role = "admin" | "designer" | "client";
export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  locale: string;
};

/** Current user or null (deduped per request). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & { role?: string; locale?: string };
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: (u.role as Role) ?? "client",
    locale: u.locale ?? "fr",
  };
});

/** Require a signed-in user, else redirect to sign-in (keeping return path). */
export async function requireUser(returnTo?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    const locale = await getLocale();
    const href = returnTo ? `/connexion?next=${encodeURIComponent(returnTo)}` : "/connexion";
    return redirect({ href, locale });
  }
  return user;
}

/** Require one of the given roles; renders 404 otherwise (does not reveal staff areas). */
export async function requireRole(roles: Role[], returnTo?: string): Promise<SessionUser> {
  const user = await requireUser(returnTo);
  if (!roles.includes(user.role)) notFound();
  return user;
}

export const isStaff = (u: Pick<SessionUser, "role"> | null | undefined) =>
  !!u && (u.role === "admin" || u.role === "designer");

/** For Server Actions / route handlers: throws instead of redirecting. */
export async function assertRole(roles: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("unauthenticated");
  if (!roles.includes(user.role)) throw new AuthError("forbidden");
  return user;
}

export class AuthError extends Error {
  constructor(public code: "unauthenticated" | "forbidden") {
    super(code);
  }
}
