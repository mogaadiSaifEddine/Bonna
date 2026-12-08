import { describe, expect, it } from "vitest";
import { PLAN_FEATURES, showFileMenu, yearlySaving } from "./menu-plans";
import { isOnline, subscriptionState } from "./subscription";
import {
  canCreateRestaurant, latestPerRestaurant, MAX_SELF_SERVE_RESTAURANTS, reminderDue, TRIAL_DAYS, TRIAL_PLAN, trialEligible, trialPeriod,
} from "./trial";

describe("free trial", () => {
  it("lasts TRIAL_DAYS inclusive and unlocks ordering", () => {
    expect(TRIAL_DAYS).toBe(14);
    expect(trialPeriod("2026-12-08")).toEqual({ startsOn: "2026-12-08", endsOn: "2026-12-21" });
    expect(trialPeriod("2026-12-25")).toEqual({ startsOn: "2026-12-25", endsOn: "2027-01-07" });
    expect(PLAN_FEATURES[TRIAL_PLAN].ordering).toBe(true);
  });

  it("is online during the trial, expiring at the end, offline the day after (no grace)", () => {
    const sub = { endsOn: "2026-12-21", status: "active" as const, trial: true };
    expect(subscriptionState(sub, "2026-12-08")).toBe("active");
    expect(subscriptionState(sub, "2026-12-18")).toBe("expiring");
    expect(subscriptionState(sub, "2026-12-21")).toBe("expiring");
    expect(subscriptionState(sub, "2026-12-22")).toBe("expired");
    expect(isOnline(subscriptionState(sub, "2026-12-22"))).toBe(false);
    // A paid subscription ending the same day still gets its grace period.
    expect(subscriptionState({ ...sub, trial: false }, "2026-12-22")).toBe("grace");
    expect(subscriptionState({ ...sub, status: "cancelled" }, "2026-12-08")).toBe("cancelled");
  });

  it("is granted once per client", () => {
    expect(trialEligible({ trialUsedAt: null }, false)).toBe(true);
    expect(trialEligible({ trialUsedAt: new Date() }, false)).toBe(false);
    expect(trialEligible({ trialUsedAt: null }, true)).toBe(false);
    expect(trialEligible(null, false)).toBe(false);
  });

  it("limits self-serve restaurants", () => {
    expect(canCreateRestaurant(0)).toBe(true);
    expect(canCreateRestaurant(MAX_SELF_SERVE_RESTAURANTS)).toBe(false);
  });
});

describe("reminders", () => {
  it("uses trial thresholds for trials and renewal thresholds otherwise", () => {
    const renewal = [14, 7, 1];
    expect(reminderDue({ endsOn: "2026-12-21", trial: true }, "2026-12-18", renewal)).toEqual({ kind: "trial", left: 3 });
    expect(reminderDue({ endsOn: "2026-12-21", trial: true }, "2026-12-14", renewal)).toBeNull();
    expect(reminderDue({ endsOn: "2026-12-21", trial: false }, "2026-12-14", renewal)).toEqual({ kind: "renewal", left: 7 });
    expect(reminderDue({ endsOn: "2026-12-21", trial: false }, "2026-12-18", renewal)).toBeNull();
  });

  it("only considers the latest subscription of each restaurant", () => {
    const rows = [
      { id: "trial", restaurantId: "r1", endsOn: "2026-12-21" },
      { id: "pack", restaurantId: "r1", endsOn: "2027-12-21" },
      { id: "other", restaurantId: "r2", endsOn: "2026-12-30" },
    ];
    expect(latestPerRestaurant(rows).map((r) => r.id).sort()).toEqual(["other", "pack"]);
  });
});

describe("plans", () => {
  it("makes basic a structured menu that Bonna edits", () => {
    expect(PLAN_FEATURES.basic.structured).toBe(true);
    expect(PLAN_FEATURES.basic.canSelfEdit).toBe(false);
  });

  it("keeps showing an uploaded file until structured items exist", () => {
    expect(showFileMenu({ structured: true, hasFile: true, structuredItems: 0 })).toBe(true);
    expect(showFileMenu({ structured: true, hasFile: true, structuredItems: 2 })).toBe(false);
    expect(showFileMenu({ structured: false, hasFile: true, structuredItems: 2 })).toBe(true);
    expect(showFileMenu({ structured: true, hasFile: false, structuredItems: 0 })).toBe(false);
  });

  it("computes the yearly saving", () => {
    expect(yearlySaving({ monthly: 15000, yearly: 150000 })).toBe(30000);
    expect(yearlySaving({ monthly: 10000, yearly: 130000 })).toBe(0);
  });
});
