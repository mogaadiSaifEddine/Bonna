import { describe, expect, it } from "vitest";
import { rotationDue } from "@/lib/token-rotation";

const now = new Date("2026-12-08T02:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();

describe("rotationDue", () => {
  it("never rotates when the schedule is off", () => {
    expect(rotationDue({ tokenRotation: "off", tokenRotatedAt: null }, now)).toBe(false);
    expect(rotationDue({ tokenRotation: "off", tokenRotatedAt: hoursAgo(10_000) }, now)).toBe(false);
  });

  it("rotates on the first run when never rotated", () => {
    expect(rotationDue({ tokenRotation: "daily", tokenRotatedAt: null }, now)).toBe(true);
  });

  it("rotates daily once a day has passed, with one hour of slack", () => {
    expect(rotationDue({ tokenRotation: "daily", tokenRotatedAt: hoursAgo(12) }, now)).toBe(false);
    expect(rotationDue({ tokenRotation: "daily", tokenRotatedAt: hoursAgo(23.5) }, now)).toBe(true);
  });

  it("rotates weekly only after a week", () => {
    expect(rotationDue({ tokenRotation: "weekly", tokenRotatedAt: hoursAgo(24 * 6) }, now)).toBe(false);
    expect(rotationDue({ tokenRotation: "weekly", tokenRotatedAt: hoursAgo(24 * 7) }, now)).toBe(true);
  });
});
