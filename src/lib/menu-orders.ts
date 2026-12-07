import { randomBytes } from "node:crypto";

export * from "./order-rules";

const TOKEN_ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";

/** Random, unguessable table token for the QR code (never the table number). 16 chars ≈ 80 bits. */
export function generateTableToken(length = 16): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  return out;
}
