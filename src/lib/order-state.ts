/**
 * Order state machine (pure). Every status change in the app goes through
 * `assertTransition`, so rules live in one tested place.
 *
 * brief_received → in_design → proof_sent ⇄ changes_requested → approved
 *   → deposit_pending → deposit_paid → printing → shipped → delivered → completed
 *   (+ cancelled from any status before shipping)
 *
 * Design-phase statuses (brief_received … changes_requested) are derived from
 * the order items by `deriveDesignStatus` and moved by the "system" actor.
 */
import type { OrderStatus } from "@/db/schema";

export type Actor = "admin" | "designer" | "client" | "system";
export type ItemDesignStatus = "awaiting_brief" | "in_design" | "proof_sent" | "changes_requested" | "approved" | "not_required";

export type TransitionContext = {
  depositMillimes: number;
  depositConfirmed: boolean;
  balanceConfirmed: boolean;
  allItemsApproved: boolean;
};

export const DESIGN_PHASE: OrderStatus[] = ["brief_received", "in_design", "proof_sent", "changes_requested"];
export const FINAL: OrderStatus[] = ["completed", "cancelled"];

type Rule = { to: OrderStatus; actors: Actor[]; guard?: (c: TransitionContext) => string | null };

const needsApproval = (c: TransitionContext) => (c.allItemsApproved ? null : "items_not_approved");
const needsDeposit = (c: TransitionContext) => (c.depositMillimes > 0 ? null : "no_deposit_due");
const noDeposit = (c: TransitionContext) =>
  c.depositMillimes === 0 || c.depositConfirmed ? null : "deposit_not_paid";
const depositPaid = (c: TransitionContext) => (c.depositConfirmed ? null : "deposit_not_paid");
const balancePaid = (c: TransitionContext) => (c.balanceConfirmed ? null : "balance_not_paid");

const staff: Actor[] = ["admin", "designer"];
const cancel = (actors: Actor[]): Rule => ({ to: "cancelled", actors });

export const TRANSITIONS: Record<OrderStatus, Rule[]> = {
  brief_received: [
    { to: "in_design", actors: [...staff, "system"] },
    { to: "proof_sent", actors: ["system"] },
    { to: "approved", actors: ["system"], guard: needsApproval },
    cancel(["admin", "client"]),
  ],
  in_design: [
    { to: "proof_sent", actors: [...staff, "system"] },
    { to: "brief_received", actors: ["system"] },
    { to: "changes_requested", actors: ["system"] },
    { to: "approved", actors: ["system"], guard: needsApproval },
    cancel(["admin", "client"]),
  ],
  proof_sent: [
    { to: "changes_requested", actors: ["client", "system"] },
    { to: "approved", actors: ["client", "system"], guard: needsApproval },
    { to: "in_design", actors: [...staff, "system"] },
    cancel(["admin"]),
  ],
  changes_requested: [
    { to: "in_design", actors: [...staff, "system"] },
    { to: "proof_sent", actors: [...staff, "system"] },
    { to: "approved", actors: ["system"], guard: needsApproval },
    cancel(["admin"]),
  ],
  approved: [
    { to: "deposit_pending", actors: ["system", "admin"], guard: needsDeposit },
    { to: "deposit_paid", actors: ["system", "admin"], guard: depositPaid },
    { to: "printing", actors: ["system", "admin"], guard: noDeposit },
    cancel(["admin"]),
  ],
  deposit_pending: [
    { to: "deposit_paid", actors: ["admin", "system"], guard: depositPaid },
    cancel(["admin"]),
  ],
  deposit_paid: [{ to: "printing", actors: staff }, cancel(["admin"])],
  printing: [{ to: "shipped", actors: staff }, cancel(["admin"])],
  shipped: [{ to: "delivered", actors: staff }],
  delivered: [{ to: "completed", actors: ["admin", "system"], guard: balancePaid }],
  completed: [],
  cancelled: [],
};

export class TransitionError extends Error {
  constructor(
    public from: OrderStatus,
    public to: OrderStatus,
    public reason: string,
  ) {
    super(`Cannot move order from ${from} to ${to}: ${reason}`);
  }
}

export function checkTransition(from: OrderStatus, to: OrderStatus, actor: Actor, ctx: TransitionContext): string | null {
  if (from === to) return "same_status";
  const rule = TRANSITIONS[from].find((r) => r.to === to);
  if (!rule) return "not_allowed";
  if (!rule.actors.includes(actor)) return "forbidden";
  return rule.guard?.(ctx) ?? null;
}

export function assertTransition(from: OrderStatus, to: OrderStatus, actor: Actor, ctx: TransitionContext): void {
  const reason = checkTransition(from, to, actor, ctx);
  if (reason) throw new TransitionError(from, to, reason);
}

/** Transitions a given actor may trigger manually now (for admin buttons). */
export function availableTransitions(from: OrderStatus, actor: Actor, ctx: TransitionContext): OrderStatus[] {
  return TRANSITIONS[from].filter((r) => checkTransition(from, r.to, actor, ctx) === null).map((r) => r.to);
}

/** Order status implied by its items during the design phase. */
export function deriveDesignStatus(items: ItemDesignStatus[]): OrderStatus {
  const design = items.filter((s) => s !== "not_required");
  if (design.length === 0 || design.every((s) => s === "approved")) return "approved";
  if (design.some((s) => s === "changes_requested")) return "changes_requested";
  if (design.some((s) => s === "proof_sent")) return "proof_sent";
  if (design.some((s) => s === "in_design")) return "in_design";
  return "brief_received";
}

/** After approval: next status given the deposit situation. */
export function statusAfterApproval(ctx: Pick<TransitionContext, "depositMillimes" | "depositConfirmed">): OrderStatus {
  if (ctx.depositMillimes <= 0) return "printing";
  return ctx.depositConfirmed ? "deposit_paid" : "deposit_pending";
}

/* ------------------------------ item level ------------------------------ */

const ITEM_TRANSITIONS: Record<ItemDesignStatus, ItemDesignStatus[]> = {
  awaiting_brief: ["in_design", "proof_sent", "approved"],
  in_design: ["proof_sent", "approved", "awaiting_brief"],
  proof_sent: ["changes_requested", "approved", "in_design", "proof_sent"],
  changes_requested: ["proof_sent", "in_design"],
  approved: [],
  not_required: [],
};

export function canItemTransition(from: ItemDesignStatus, to: ItemDesignStatus) {
  return ITEM_TRANSITIONS[from].includes(to);
}

/** Proofs can be uploaded while the item is not yet approved. */
export const canUploadProof = (s: ItemDesignStatus) => ["awaiting_brief", "in_design", "proof_sent", "changes_requested"].includes(s);
/** Client can act on the latest proof only while it's awaiting review. */
export const canReviewProof = (s: ItemDesignStatus) => s === "proof_sent";
