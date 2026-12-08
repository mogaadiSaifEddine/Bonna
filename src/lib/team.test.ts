import { describe, expect, it } from "vitest";
import {
  can,
  isPhoneLoginEmail,
  phoneFromLoginEmail,
  phoneLoginEmail,
  resolveOpsRole,
  signInEmailFor,
  teamNav,
  type OpsCapability,
  type OpsRole,
} from "@/lib/team";

const OWNER = { id: "owner-a", role: "client" as const };
const ADMIN = { id: "admin", role: "admin" as const };
const DESIGNER = { id: "designer", role: "designer" as const };
const WAITER = { id: "waiter-a", role: "client" as const };
const STRANGER = { id: "someone", role: "client" as const };

const ctxA = (membership: { role: "waiter" | "manager"; active: boolean } | null = null) => ({ ownerUserId: OWNER.id, membership });

describe("resolveOpsRole", () => {
  it("platform staff, owner, active members; nothing for strangers or anonymous", () => {
    expect(resolveOpsRole(ADMIN, ctxA())).toBe("platform");
    expect(resolveOpsRole(DESIGNER, ctxA())).toBe("platform");
    expect(resolveOpsRole(OWNER, ctxA())).toBe("owner");
    expect(resolveOpsRole(WAITER, ctxA({ role: "waiter", active: true }))).toBe("waiter");
    expect(resolveOpsRole(WAITER, ctxA({ role: "manager", active: true }))).toBe("manager");
    expect(resolveOpsRole(STRANGER, ctxA())).toBeNull();
    expect(resolveOpsRole(null, ctxA())).toBeNull();
    expect(resolveOpsRole(undefined, ctxA({ role: "manager", active: true }))).toBeNull();
  });

  it("a deactivated member gets nothing", () => {
    expect(resolveOpsRole(WAITER, ctxA({ role: "manager", active: false }))).toBeNull();
  });

  it("another restaurant's staff has no membership here, so no role", () => {
    // Waiter of restaurant B looking at restaurant A: A's lookup has no membership row for them.
    expect(resolveOpsRole({ id: "waiter-b", role: "client" }, ctxA())).toBeNull();
  });

  it("ownership wins over a stray membership row", () => {
    expect(resolveOpsRole(OWNER, ctxA({ role: "waiter", active: true }))).toBe("owner");
  });

  it("ignores unknown membership roles", () => {
    expect(resolveOpsRole(WAITER, { ownerUserId: OWNER.id, membership: { role: "admin" as "waiter", active: true } })).toBeNull();
  });
});

describe("capability matrix", () => {
  const matrix: Record<OpsRole | "none", Record<OpsCapability, boolean>> = {
    platform: { board: true, createOrder: true, availability: true, stats: true, manageTeam: true },
    owner: { board: true, createOrder: true, availability: true, stats: true, manageTeam: true },
    manager: { board: true, createOrder: true, availability: true, stats: true, manageTeam: false },
    waiter: { board: true, createOrder: true, availability: false, stats: false, manageTeam: false },
    none: { board: false, createOrder: false, availability: false, stats: false, manageTeam: false },
  };
  for (const [role, caps] of Object.entries(matrix)) {
    for (const [cap, allowed] of Object.entries(caps)) {
      it(`${role} ${allowed ? "can" : "cannot"} ${cap}`, () => {
        expect(can(role === "none" ? null : (role as OpsRole), cap as OpsCapability)).toBe(allowed);
      });
    }
  }

  it("team navigation follows the matrix", () => {
    expect(teamNav("waiter")).toEqual(["board"]);
    expect(teamNav("manager")).toEqual(["board", "availability", "stats"]);
    expect(teamNav("owner")).toEqual(["board", "availability", "stats"]);
  });
});

describe("phone logins", () => {
  it("maps Tunisian numbers to a reserved, undeliverable address", () => {
    expect(phoneLoginEmail("22 123 456")).toBe("21622123456@phone.bonna.invalid");
    expect(phoneLoginEmail("+216 22 123 456")).toBe("21622123456@phone.bonna.invalid");
    expect(phoneLoginEmail("abc")).toBeNull();
    expect(isPhoneLoginEmail("21622123456@phone.bonna.invalid")).toBe(true);
    expect(isPhoneLoginEmail("21622123456@PHONE.BONNA.INVALID")).toBe(true);
    expect(isPhoneLoginEmail("amine@example.tn")).toBe(false);
    expect(phoneFromLoginEmail("21622123456@phone.bonna.invalid")).toBe("21622123456");
    expect(phoneFromLoginEmail("amine@example.tn")).toBeNull();
  });

  it("sign-in accepts an e-mail or a phone number", () => {
    expect(signInEmailFor("  Amine@Example.tn ")).toBe("amine@example.tn");
    expect(signInEmailFor("22123456")).toBe("21622123456@phone.bonna.invalid");
    expect(signInEmailFor("(+216) 22-123-456")).toBe("21622123456@phone.bonna.invalid");
    expect(signInEmailFor("amine")).toBeNull();
    expect(signInEmailFor("")).toBeNull();
    expect(signInEmailFor("123")).toBeNull();
  });
});
