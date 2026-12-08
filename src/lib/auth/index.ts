import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { emailLayout, sendEmail } from "@/lib/email";
import { appUrl, env } from "@/lib/env";
import { isPhoneLoginEmail } from "@/lib/team";

/** Origins allowed to call the auth API: the configured URL plus Vercel's own deployment hosts. */
const trustedOrigins = [
  env().BETTER_AUTH_URL,
  appUrl(),
  ...[process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
    .filter((h): h is string => !!h)
    .map((h) => `https://${h}`),
].filter((o): o is string => !!o);

export const auth = betterAuth({
  appName: "Bonna",
  secret: env().BETTER_AUTH_SECRET,
  baseURL: env().BETTER_AUTH_URL ?? appUrl(),
  trustedOrigins: [...new Set(trustedOrigins)],
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
    schema: {
      users: schema.users,
      sessions: schema.sessions,
      accounts: schema.accounts,
      verifications: schema.verifications,
    },
  }),
  advanced: {
    database: { generateId: "uuid" },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Accounts are created by checkout or by an admin; no public sign-up page.
    disableSignUp: false,
  },
  databaseHooks: {
    user: {
      create: {
        // Phone logins of team members are created by their restaurant owner only (direct insert in
        // src/server/actions/team.ts), never through sign-up: nobody can squat a waiter's phone number.
        before: async (user) => {
          if (isPhoneLoginEmail(user.email)) return false;
        },
        // Every account gets a client record, so staff can attach restaurants and orders to it.
        after: async (user) => {
          await db.insert(schema.clients).values({ userId: user.id, phone: (user as { phone?: string | null }).phone ?? null }).onConflictDoNothing({ target: schema.clients.userId });
        },
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
    // End-to-end runs sign in dozens of times from one IP; never set this in production.
    ...(process.env.AUTH_RATE_LIMIT_RELAXED === "1" ? { customRules: { "/sign-in/email": false as const } } : {}),
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "client", input: false },
      phone: { type: "string", required: false, input: true },
      locale: { type: "string", required: false, defaultValue: "fr", input: true },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 60 * 30,
      disableSignUp: true,
      storeToken: "hashed",
      sendMagicLink: async ({ email, url }) => {
        await sendEmail({
          to: email,
          subject: "Votre lien de connexion Bonna",
          text: `Connectez-vous à Bonna : ${url}\n\nCe lien expire dans 30 minutes.`,
          html: emailLayout({
            title: "Connexion à Bonna",
            body: "<p>Cliquez sur le bouton ci-dessous pour accéder à votre espace (commandes, épreuves, menu).</p><p>Ce lien expire dans 30 minutes.</p>",
            cta: { label: "Se connecter", url },
          }),
        });
      },
    }),
    nextCookies(), // must be last
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
