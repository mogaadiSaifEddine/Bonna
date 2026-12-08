import { z } from "zod";

/** An empty value in .env (e.g. `BETTER_AUTH_URL=`) means "not set": use the default or leave it undefined. */
const blankAsUnset = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalString = <T extends z.ZodType>(s: T) => z.preprocess(blankAsUnset, s.optional());

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.preprocess(
    (v) => blankAsUnset(v) ?? "dev-secret-change-me-please-32chars",
    z.string().min(16),
  ),
  BETTER_AUTH_URL: optionalString(z.url()),
  NEXT_PUBLIC_APP_URL: z.preprocess((v) => blankAsUnset(v) ?? "http://localhost:3000", z.url()),
  NEXT_PUBLIC_SHORT_BASE_URL: optionalString(z.url()),
  RESEND_API_KEY: optionalString(z.string()),
  EMAIL_FROM: z.preprocess((v) => blankAsUnset(v) ?? "Bonna <no-reply@bonna.tn>", z.string()),
  ADMIN_WHATSAPP: z.preprocess((v) => blankAsUnset(v) ?? "21696554298", z.string()),
  ADMIN_EMAIL: optionalString(z.string()),
  STORAGE_DRIVER: z.preprocess((v) => blankAsUnset(v) ?? "db", z.enum(["db"])),
  UPLOAD_MAX_BYTES: z.preprocess((v) => blankAsUnset(v) ?? 4 * 1024 * 1024, z.coerce.number().int().positive()),
  FILE_URL_SECRET: optionalString(z.string().min(16)),
  /** Web push (staff board alerts). All three set = enabled; otherwise push is silently off. */
  VAPID_PUBLIC_KEY: optionalString(z.string()),
  VAPID_PRIVATE_KEY: optionalString(z.string()),
  VAPID_SUBJECT: optionalString(z.string()),
  /** Claude API key for AI menu translation; unset = the feature is hidden. */
  ANTHROPIC_API_KEY: optionalString(z.string()),
  MENU_TRANSLATE_MODEL: z.preprocess((v) => blankAsUnset(v) ?? "claude-haiku-5-5", z.string()),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated server env (lazy, so builds don't fail on missing runtime vars). */
export function env(): Env {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}

/** Explicit NEXT_PUBLIC_APP_URL, else the Vercel production domain, else the localhost default. */
export const appUrl = () => {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = explicit || (vercel ? `https://${vercel}` : env().NEXT_PUBLIC_APP_URL);
  return url.replace(/\/$/, "");
};
export const shortBaseUrl = () => (env().NEXT_PUBLIC_SHORT_BASE_URL ?? appUrl()).replace(/\/$/, "");
