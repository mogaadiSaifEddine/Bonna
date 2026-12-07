import { describe, expect, it } from "vitest";
import { ORDER_STATUSES } from "@/db/schema";
import {
  assertTransition,
  availableTransitions,
  canItemTransition,
  checkTransition,
  deriveDesignStatus,
  statusAfterApproval,
  TRANSITIONS,
  TransitionError,
  type TransitionContext,
} from "./order-state";

const ctx = (o: Partial<TransitionContext> = {}): TransitionContext => ({
  depositMillimes: 50000,
  depositConfirmed: false,
  balanceConfirmed: false,
  allItemsApproved: false,
  ...o,
});

describe("order state machine", () => {
  it("defines rules for every status", () => {
    for (const s of ORDER_STATUSES) expect(TRANSITIONS[s]).toBeDefined();
  });

  it("walks the happy path with the right actors", () => {
    const steps: [Parameters<typeof assertTransition>[0], Parameters<typeof assertTransition>[1], Parameters<typeof assertTransition>[2], Partial<TransitionContext>][] = [
      ["brief_received", "in_design", "designer", {}],
      ["in_design", "proof_sent", "designer", {}],
      ["proof_sent", "changes_requested", "client", {}],
      ["changes_requested", "proof_sent", "designer", {}],
      ["proof_sent", "approved", "client", { allItemsApproved: true }],
      ["approved", "deposit_pending", "system", {}],
      ["deposit_pending", "deposit_paid", "admin", { depositConfirmed: true }],
      ["deposit_paid", "printing", "designer", {}],
      ["printing", "shipped", "admin", {}],
      ["shipped", "delivered", "admin", {}],
      ["delivered", "completed", "admin", { balanceConfirmed: true }],
    ];
    for (const [from, to, actor, c] of steps) expect(() => assertTransition(from, to, actor, ctx(c))).not.toThrow();
  });

  it("blocks approval until every item is approved", () => {
    expect(checkTransition("proof_sent", "approved", "client", ctx())).toBe("items_not_approved");
  });

  it("blocks printing without a confirmed deposit", () => {
    expect(checkTransition("deposit_pending", "deposit_paid", "admin", ctx())).toBe("deposit_not_paid");
    expect(checkTransition("approved", "printing", "admin", ctx())).toBe("deposit_not_paid");
    expect(checkTransition("approved", "printing", "admin", ctx({ depositMillimes: 0 }))).toBeNull();
    expect(checkTransition("deposit_pending", "printing", "admin", ctx({ depositConfirmed: true }))).toBe("not_allowed");
  });

  it("requires the balance before completing", () => {
    expect(checkTransition("delivered", "completed", "admin", ctx())).toBe("balance_not_paid");
  });

  it("enforces actor permissions", () => {
    expect(checkTransition("deposit_paid", "printing", "client", ctx())).toBe("forbidden");
    expect(checkTransition("proof_sent", "approved", "designer", ctx({ allItemsApproved: true }))).toBe("forbidden");
    expect(checkTransition("printing", "cancelled", "client", ctx())).toBe("forbidden");
    expect(checkTransition("brief_received", "cancelled", "client", ctx())).toBeNull();
    expect(checkTransition("deposit_pending", "deposit_paid", "designer", ctx({ depositConfirmed: true }))).toBe("forbidden");
  });

  it("rejects skipping steps, final states and no-ops", () => {
    expect(checkTransition("brief_received", "printing", "admin", ctx())).toBe("not_allowed");
    expect(checkTransition("shipped", "cancelled", "admin", ctx())).toBe("not_allowed");
    expect(checkTransition("completed", "cancelled", "admin", ctx())).toBe("not_allowed");
    expect(checkTransition("cancelled", "in_design", "admin", ctx())).toBe("not_allowed");
    expect(checkTransition("printing", "printing", "admin", ctx())).toBe("same_status");
    expect(() => assertTransition("brief_received", "shipped", "admin", ctx())).toThrow(TransitionError);
  });

  it("lists available manual transitions", () => {
    expect(availableTransitions("deposit_paid", "designer", ctx())).toEqual(["printing"]);
    expect(availableTransitions("deposit_paid", "admin", ctx())).toEqual(["printing", "cancelled"]);
    expect(availableTransitions("completed", "admin", ctx())).toEqual([]);
  });
});

describe("design status derivation", () => {
  it("derives the order status from items", () => {
    expect(deriveDesignStatus(["awaiting_brief", "awaiting_brief"])).toBe("brief_received");
    expect(deriveDesignStatus(["awaiting_brief", "in_design"])).toBe("in_design");
    expect(deriveDesignStatus(["in_design", "proof_sent"])).toBe("proof_sent");
    expect(deriveDesignStatus(["approved", "proof_sent", "changes_requested"])).toBe("changes_requested");
    expect(deriveDesignStatus(["approved", "approved", "not_required"])).toBe("approved");
    expect(deriveDesignStatus(["not_required"])).toBe("approved");
  });
  it("chooses the post-approval status from the deposit", () => {
    expect(statusAfterApproval({ depositMillimes: 1000, depositConfirmed: false })).toBe("deposit_pending");
    expect(statusAfterApproval({ depositMillimes: 1000, depositConfirmed: true })).toBe("deposit_paid");
    expect(statusAfterApproval({ depositMillimes: 0, depositConfirmed: false })).toBe("printing");
  });
  it("guards item transitions", () => {
    expect(canItemTransition("proof_sent", "approved")).toBe(true);
    expect(canItemTransition("approved", "changes_requested")).toBe(false);
    expect(canItemTransition("changes_requested", "approved")).toBe(false);
  });
});
