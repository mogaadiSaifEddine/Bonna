import { normalizeTnPhone } from "@/lib/whatsapp";

/* -------------------------------------------------------------------------- */
/* Restaurant team: roles and capabilities (pure, shared by server and tests)  */
/* -------------------------------------------------------------------------- */

export const TEAM_ROLES = ["waiter", "manager"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

/**
 * How a user relates to one restaurant's day-to-day operations:
 * - platform: Bonna admin / designer (everything, as today)
 * - owner: the client who owns the restaurant
 * - manager / waiter: active members of the restaurant's team
 */
export type OpsRole = "platform" | "owner" | TeamRole;

export type OpsCapability =
  /** Orders board, tabs view, service requests, status changes, close / move tabs. */
  | "board"
  /** Enter an order for a diner from the board. */
  | "createOrder"
  /** Mark menu items available / unavailable. */
  | "availability"
  /** Orders statistics. */
  | "stats"
  /** Add, deactivate and remove team members. */
  | "manageTeam";

const CAPABILITIES: Record<OpsRole, readonly OpsCapability[]> = {
  platform: ["board", "createOrder", "availability", "stats", "manageTeam"],
  owner: ["board", "createOrder", "availability", "stats", "manageTeam"],
  manager: ["board", "createOrder", "availability", "stats"],
  waiter: ["board", "createOrder"],
};

export type OpsUser = { id: string; role: "admin" | "designer" | "client" };
export type Membership = { role: TeamRole; active: boolean };

/**
 * Resolves the user's role for one restaurant. Platform staff first, then ownership,
 * then an active team membership. Inactive memberships grant nothing.
 */
export function resolveOpsRole(
  user: OpsUser | null | undefined,
  ctx: { ownerUserId: string | null; membership: Membership | null },
): OpsRole | null {
  if (!user) return null;
  if (user.role === "admin" || user.role === "designer") return "platform";
  if (ctx.ownerUserId && ctx.ownerUserId === user.id) return "owner";
  if (ctx.membership?.active && TEAM_ROLES.includes(ctx.membership.role)) return ctx.membership.role;
  return null;
}

export function can(role: OpsRole | null | undefined, capability: OpsCapability): boolean {
  return !!role && CAPABILITIES[role].includes(capability);
}

/** Pages a team member may open under the team area, by role. */
export function teamNav(role: OpsRole): ("board" | "availability" | "stats")[] {
  return (["board", "availability", "stats"] as const).filter((c) => can(role, c));
}

/* -------------------------------------------------------------------------- */
/* Login identifiers                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Team members without an e-mail sign in with their phone number. Better Auth needs an
 * e-mail, so the phone maps to a reserved, undeliverable address (RFC 2606 `.invalid`).
 * The mapping is deterministic, so the sign-in form needs no lookup (no account enumeration).
 */
export const PHONE_LOGIN_DOMAIN = "phone.bonna.invalid";

export function phoneLoginEmail(phone: string): string | null {
  const n = normalizeTnPhone(phone);
  return n ? `${n}@${PHONE_LOGIN_DOMAIN}` : null;
}

export function isPhoneLoginEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${PHONE_LOGIN_DOMAIN}`);
}

/** Phone shown for a phone-login address, else null. */
export function phoneFromLoginEmail(email: string): string | null {
  return isPhoneLoginEmail(email) ? email.split("@")[0] : null;
}

/**
 * What the sign-in form sends to Better Auth: an e-mail as typed, or the phone-login
 * address when the identifier looks like a phone number. Null when neither.
 */
export function signInEmailFor(identifier: string): string | null {
  const v = identifier.trim();
  if (!v) return null;
  if (v.includes("@")) return v.toLowerCase();
  if (!/^[+\d\s().-]+$/.test(v)) return null;
  return phoneLoginEmail(v);
}

/** Owner-set initial passwords: Better Auth minimum (8) and a sane maximum. */
export const TEAM_PASSWORD = { min: 8, max: 128 } as const;
export const MAX_TEAM_MEMBERS = 30;
