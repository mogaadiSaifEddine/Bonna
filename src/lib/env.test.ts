import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEYS = ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SHORT_BASE_URL", "FILE_URL_SECRET", "UPLOAD_MAX_BYTES"];
const saved: Record<string, string | undefined> = {};

async function loadEnv() {
  vi.resetModules();
  return (await import("@/lib/env")).env();
}

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("env validation", () => {
  it("treats blank optional values as unset instead of failing", async () => {
    process.env.DATABASE_URL = "postgres://u:p@localhost:5432/db";
    process.env.BETTER_AUTH_SECRET = "";
    process.env.BETTER_AUTH_URL = "";
    process.env.NEXT_PUBLIC_SHORT_BASE_URL = "  ";
    process.env.FILE_URL_SECRET = "";
    process.env.UPLOAD_MAX_BYTES = "";
    process.env.NEXT_PUBLIC_APP_URL = "";
    const e = await loadEnv();
    expect(e.BETTER_AUTH_URL).toBeUndefined();
    expect(e.NEXT_PUBLIC_SHORT_BASE_URL).toBeUndefined();
    expect(e.FILE_URL_SECRET).toBeUndefined();
    expect(e.BETTER_AUTH_SECRET).toBe("dev-secret-change-me-please-32chars");
    expect(e.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(e.UPLOAD_MAX_BYTES).toBe(4 * 1024 * 1024);
  });

  it("still rejects a real value that is invalid", async () => {
    process.env.DATABASE_URL = "postgres://u:p@localhost:5432/db";
    process.env.BETTER_AUTH_URL = "not-a-url";
    await expect(loadEnv()).rejects.toThrow();
  });
});
