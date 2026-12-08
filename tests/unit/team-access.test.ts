/**
 * Access matrix for restaurant operations, through the real server actions and the real
 * authorization code (src/server/team.ts + src/lib/team.ts). Only the session, the
 * membership lookup and the database are stubbed: any database call made after the
 * access check throws REACHED_DB, which proves the request got past authorization.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const REACHED_DB = "REACHED_DB";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

type User = { id: string; email: string; name: string; role: "admin" | "designer" | "client"; locale: string };
const u = (id: string, role: User["role"] = "client"): User => ({ id, email: `${id}@x.tn`, name: id, role, locale: "fr" });
const USERS = {
  admin: u("admin", "admin"),
  ownerA: u("owner-a"),
  managerA: u("manager-a"),
  waiterA: u("waiter-a"),
  inactiveA: u("inactive-a"),
  waiterB: u("waiter-b"),
  anonymous: null,
} as const;

const session = vi.hoisted(() => ({ current: null as User | null }));

vi.mock("@/lib/auth/session", () => {
  class AuthError extends Error {
    constructor(public code: "unauthenticated" | "forbidden") {
      super(code);
    }
  }
  return {
    AuthError,
    getCurrentUser: async () => session.current,
    isStaff: (x: User | null) => !!x && (x.role === "admin" || x.role === "designer"),
  };
});

vi.mock("@/server/team-lookup", () => {
  const restaurants: Record<string, { owner: string; members: Record<string, { role: "waiter" | "manager"; active: boolean }> }> = {
    [A]: { owner: "owner-a", members: { "manager-a": { role: "manager", active: true }, "waiter-a": { role: "waiter", active: true }, "inactive-a": { role: "manager", active: false } } },
    [B]: { owner: "owner-b", members: { "waiter-b": { role: "waiter", active: true } } },
  };
  return {
    lookupOps: async (userId: string, restaurantId: string) => {
      const r = restaurants[restaurantId];
      if (!r) return null;
      return { restaurant: { id: restaurantId, slug: `r-${restaurantId.slice(0, 4)}`, clientId: "c" }, ownerUserId: r.owner, membership: r.members[userId] ?? null };
    },
  };
});

vi.mock("@/db", () => {
  const boom = () => {
    throw new Error(REACHED_DB);
  };
  return { db: new Proxy({}, { get: () => boom }) };
});

vi.mock("@/server/menus", () => ({
  currentSubscription: async () => ({ plan: "premium", status: "active", endsOn: "2099-12-31" }),
  subState: () => "active",
  revalidatePublicMenu: () => {},
  getRestaurant: async () => null,
}));
vi.mock("@/server/audit", () => ({ audit: async () => {} }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => ({ ok: true }), rateLimitAction: async () => ({ ok: true }), hashIp: (s: string) => s }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { closeTab, setOrderStatus, resolveService } = await import("@/server/actions/menu-orders");
const { createStaffOrder, setItemAvailabilityAsTeam } = await import("@/server/actions/team-orders");
const { addTeamMember, removeTeamMember, updateTeamMember } = await import("@/server/actions/team");

/** "allowed" = got past authorization (and hit the stubbed database); otherwise the error code. */
async function outcome(fn: () => Promise<{ ok: boolean; error?: string }>): Promise<string> {
  try {
    const res = await fn();
    return res.ok ? "allowed" : res.error!;
  } catch (e) {
    if (e instanceof Error && e.message === REACHED_DB) return "allowed";
    throw e;
  }
}

const order = { kind: "takeaway" as const, customerName: "Sami", lines: [{ menuItemId: ID, quantity: 1 }], idempotencyKey: "key-12345678" };

const ACTIONS = {
  setOrderStatus: (r: string) => setOrderStatus({ restaurantId: r, orderId: ID, to: "accepted" }),
  closeTab: (r: string) => closeTab({ restaurantId: r, sessionId: ID, method: "cash" }),
  resolveService: (r: string) => resolveService({ restaurantId: r, requestId: ID }),
  createStaffOrder: (r: string) => createStaffOrder({ restaurantId: r, ...order }),
  setItemAvailability: (r: string) => setItemAvailabilityAsTeam({ restaurantId: r, itemId: ID, available: false }),
  addTeamMember: (r: string) => addTeamMember({ restaurantId: r, name: "Ali", phone: "22123456", role: "waiter", password: "longenough" }),
  updateTeamMember: (r: string) => updateTeamMember({ restaurantId: r, memberId: ID, active: false }),
  removeTeamMember: (r: string) => removeTeamMember({ restaurantId: r, memberId: ID }),
} as const;

type Who = keyof typeof USERS;
const ok = "allowed";
const no = "forbidden";
const anon = "unauthenticated";

// Expected outcome on restaurant A.
const MATRIX: Record<keyof typeof ACTIONS, Record<Who, string>> = {
  setOrderStatus: { admin: ok, ownerA: ok, managerA: ok, waiterA: ok, inactiveA: no, waiterB: no, anonymous: anon },
  closeTab: { admin: ok, ownerA: ok, managerA: ok, waiterA: ok, inactiveA: no, waiterB: no, anonymous: anon },
  resolveService: { admin: ok, ownerA: ok, managerA: ok, waiterA: ok, inactiveA: no, waiterB: no, anonymous: anon },
  createStaffOrder: { admin: ok, ownerA: ok, managerA: ok, waiterA: ok, inactiveA: no, waiterB: no, anonymous: anon },
  setItemAvailability: { admin: ok, ownerA: ok, managerA: ok, waiterA: no, inactiveA: no, waiterB: no, anonymous: anon },
  addTeamMember: { admin: ok, ownerA: ok, managerA: no, waiterA: no, inactiveA: no, waiterB: no, anonymous: anon },
  updateTeamMember: { admin: ok, ownerA: ok, managerA: no, waiterA: no, inactiveA: no, waiterB: no, anonymous: anon },
  removeTeamMember: { admin: ok, ownerA: ok, managerA: no, waiterA: no, inactiveA: no, waiterB: no, anonymous: anon },
};

describe("restaurant operations access matrix (restaurant A)", () => {
  beforeEach(() => {
    session.current = null;
  });
  for (const [action, row] of Object.entries(MATRIX)) {
    for (const [who, expected] of Object.entries(row)) {
      it(`${action} as ${who} → ${expected}`, async () => {
        session.current = USERS[who as Who];
        expect(await outcome(() => ACTIONS[action as keyof typeof ACTIONS](A))).toBe(expected);
      });
    }
  }
});

describe("tenant scoping", () => {
  it("restaurant A's owner and team cannot act on restaurant B", async () => {
    for (const who of ["ownerA", "managerA", "waiterA"] as const) {
      session.current = USERS[who];
      for (const action of Object.values(ACTIONS)) expect(await outcome(() => action(B))).toBe("forbidden");
    }
  });

  it("restaurant B's waiter works on B only", async () => {
    session.current = USERS.waiterB;
    expect(await outcome(() => ACTIONS.createStaffOrder(B))).toBe("allowed");
    expect(await outcome(() => ACTIONS.setOrderStatus(B))).toBe("allowed");
    expect(await outcome(() => ACTIONS.addTeamMember(B))).toBe("forbidden");
  });

  it("unknown restaurants and malformed ids are refused", async () => {
    session.current = USERS.admin;
    expect(await outcome(() => ACTIONS.setOrderStatus("dddddddd-dddd-4ddd-8ddd-dddddddddddd"))).toBe("forbidden");
    expect(await outcome(() => ACTIONS.createStaffOrder("not-a-uuid"))).toBe("forbidden");
  });
});
