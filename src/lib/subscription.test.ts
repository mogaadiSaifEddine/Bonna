import { describe, expect, it } from "vitest";
import { canSelfEdit, publishedLanguages } from "./menu-plans";
import { addMonths, cycleMonths, daysLeft, isOnline, periodEnd, renewalPeriod, subscriptionState, todayInTunis } from "./subscription";

describe("subscription dates", () => {
  it("adds months with month-end clamping", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("computes inclusive period ends", () => {
    expect(periodEnd("2026-03-01", 1)).toBe("2026-03-31");
    expect(periodEnd("2026-03-01", 12)).toBe("2027-02-28");
  });

  it("derives the state from the end date", () => {
    const sub = (endsOn: string) => ({ endsOn, status: "active" as const });
    expect(subscriptionState(sub("2026-07-01"), "2026-06-01")).toBe("active");
    expect(subscriptionState(sub("2026-06-15"), "2026-06-01")).toBe("expiring");
    expect(subscriptionState(sub("2026-06-01"), "2026-06-01")).toBe("expiring");
    expect(subscriptionState(sub("2026-05-30"), "2026-06-01")).toBe("grace");
    expect(subscriptionState(sub("2026-05-20"), "2026-06-01")).toBe("expired");
    expect(subscriptionState({ endsOn: "2027-01-01", status: "cancelled" }, "2026-06-01")).toBe("cancelled");
    expect(isOnline("grace")).toBe(true);
    expect(isOnline("expired")).toBe(false);
    expect(daysLeft("2026-06-11", "2026-06-01")).toBe(10);
  });

  it("renews without losing days, or restarts today when expired", () => {
    expect(renewalPeriod({ endsOn: "2026-06-10" }, 1, "2026-06-01")).toEqual({ startsOn: "2026-06-11", endsOn: "2026-07-10" });
    expect(renewalPeriod({ endsOn: "2026-05-01" }, 12, "2026-06-01")).toEqual({ startsOn: "2026-06-01", endsOn: "2027-05-31" });
    expect(renewalPeriod(null, cycleMonths("monthly", 3), "2026-06-01")).toEqual({ startsOn: "2026-06-01", endsOn: "2026-08-31" });
  });

  it("uses the Tunis calendar for today", () => {
    // 23:30 UTC on Dec 31 is already Jan 1 in Tunis (UTC+1).
    expect(todayInTunis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("plans", () => {
  it("gates self-editing", () => {
    expect(canSelfEdit("basic")).toBe(false);
    expect(canSelfEdit("standard")).toBe(true);
    expect(canSelfEdit(null)).toBe(false);
  });

  it("limits published languages to the plan, default first", () => {
    expect(publishedLanguages("standard", ["fr", "ar", "en", "de"], "ar")).toEqual(["ar", "fr", "en"]);
    expect(publishedLanguages("premium", ["fr", "de", "it"], "de")).toEqual(["de", "fr", "it"]);
    expect(publishedLanguages("standard", ["de"], "de")).toEqual(["fr"]);
  });
});
