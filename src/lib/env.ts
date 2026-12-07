import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(16).default("dev-secret-change-me-please-32chars"),
  BETTER_AUTH_URL: z.url().optional(),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SHORT_BASE_URL: z.url().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Bonna <no-reply@bonna.tn>"),
  ADMIN_WHATSAPP: z.string().default("21696554298"),
  ADMIN_EMAIL: z.string().optional(),
  STORAGE_DRIVER: z.enum(["db"]).default("db"),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(4 * 1024 * 1024),
  FILE_URL_SECRET: z.string().min(16).optional(),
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
