import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { dbStorage } from "./db-driver";

/**
 * Storage interface. v1 keeps bytes in Postgres (`file_blobs`); swap the driver
 * for R2 / Vercel Blob later without touching callers.
 */
export interface StorageDriver {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

export function storage(): StorageDriver {
  switch (env().STORAGE_DRIVER) {
    case "db":
    default:
      return dbStorage;
  }
}

export function newStorageKey(prefix: string, filename: string) {
  const ext = filename.includes(".") ? filename.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "") : "bin";
  return `${prefix}/${new Date().getUTCFullYear()}/${randomUUID()}.${ext || "bin"}`;
}

/* ----------------------------- signed URLs ------------------------------ */

const secret = () => env().FILE_URL_SECRET ?? env().BETTER_AUTH_SECRET;

function sign(uploadId: string, exp: number) {
  return createHmac("sha256", secret()).update(`${uploadId}.${exp}`).digest("base64url");
}

/** Short-lived URL for a private upload (default 15 minutes). */
export function signedFileUrl(uploadId: string, ttlSeconds = 900) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return `/api/files/${uploadId}?exp=${exp}&sig=${sign(uploadId, exp)}`;
}

export function publicFileUrl(uploadId: string) {
  return `/api/files/${uploadId}`;
}

export function verifyFileSignature(uploadId: string, exp: string | null, sig: string | null) {
  if (!exp || !sig) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(uploadId, expNum));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
