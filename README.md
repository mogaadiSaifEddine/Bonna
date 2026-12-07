# Bonna

Print + digital platform for restaurants in Tunisia: custom printed items (designed by our team, approved online), multilingual digital QR menus, and dynamic short links behind every QR / NFC tag.

**Stack:** Next.js 16 (App Router, Server Components, Server Actions) · TypeScript · Neon Postgres + Drizzle ORM · Better Auth · Tailwind CSS 4 + shadcn/ui · next-intl (FR default, AR with RTL, EN) · Zod · Resend · Vercel.

> Status: **Phase 1** (setup, schema, auth & roles, i18n skeleton, seed). See [Roadmap](#roadmap).

## Quick start

```bash
pnpm install
cp .env.example .env          # then fill in DATABASE_URL, DATABASE_URL_UNPOOLED, BETTER_AUTH_SECRET
pnpm db:migrate               # apply migrations
pnpm db:seed                  # demo data (refuses to wipe a DB with orders unless SEED_FORCE=1)
pnpm dev                      # http://localhost:3000
```

Demo accounts (password `Bonna2026!`, or `SEED_PASSWORD`):

| Email | Role |
| --- | --- |
| admin@bonna.tn | admin |
| designer@bonna.tn | designer |
| amine@example.tn | client (Café El Medina) |
| leila@example.tn | client (Dar Yasmine) |

## Neon setup

1. Create a project at [console.neon.tech](https://console.neon.tech) (region close to your users, e.g. `eu-central-1`).
2. **Create a `dev` branch** (Branches → New branch from `main`) and use its connection strings locally. Keep `main` for production. Branches are copy-on-write, so you can reset `dev` to `main` at any time.
3. From the branch's **Connect** dialog, copy:
   - the **pooled** string (host contains `-pooler`) → `DATABASE_URL`
   - the **direct** string → `DATABASE_URL_UNPOOLED`
4. Run `pnpm db:migrate` then `pnpm db:seed`.

The app connects with `@neondatabase/serverless` over WebSockets (port 443), which supports interactive transactions. If `DATABASE_URL` points at `localhost`, it uses `node-postgres` instead (handy for tests and CI); override with `DB_DRIVER=neon|pg`.

## Migrations

```bash
pnpm db:generate --name <change>   # create SQL from src/db/schema.ts → src/db/migrations
pnpm db:migrate                    # apply pending migrations (uses DATABASE_URL_UNPOOLED)
```

Never use `drizzle-kit push` against production. `db:migrate` uses Drizzle's migrator through the Neon driver, so it works on Vercel, in CI, and on networks that block port 5432.

## Environment variables

See [`.env.example`](.env.example). Never commit `.env`.

## Scripts

| Script | What |
| --- | --- |
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `next typegen` + `tsc --noEmit` |
| `pnpm test` | Vitest unit tests |
| `pnpm test:e2e` | Playwright end-to-end tests |
| `pnpm db:generate` / `db:migrate` / `db:seed` / `db:studio` | Database |

## Architecture notes

- **Money** is stored as integer **millimes** (1 DT = 1000) and displayed as `12,500 DT` (`src/lib/money.ts`).
- **Roles:** `admin`, `designer`, `client`. `src/proxy.ts` does an optimistic cookie check for `/compte` and `/admin`. Real authorization runs server-side in every page and action (`src/lib/auth/session.ts`). Clients only ever query rows linked to their own `clients.id`.
- **Files** go through `src/lib/storage` (one interface). v1 stores bytes in Postgres (`file_blobs`); private files are served by `/api/files/[id]` to the owner, staff, or a short-lived HMAC-signed URL. Uploads are capped at 4 MB in v1 (Vercel body limit). Switch to R2 / Vercel Blob by adding a driver.
- **i18n:** French is the default (no URL prefix); `/ar` (RTL) and `/en`. Messages live in `src/messages/*.json`. Digital menus can also use DE / IT / RU.
- **Caching:** the classic model (`cacheComponents: false`). Public pages are statically generated; the public menu `/m/[slug]` will be revalidated on edit.

## Deploy to Vercel

1. Import the repository in Vercel (framework: Next.js; install command `pnpm install`).
2. Add the environment variables from `.env.example` for Production (Neon `main` branch) and Preview (a Neon branch, or the Neon Vercel integration, which creates a branch per preview).
3. Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the production URL.
4. Run migrations on deploy, either by setting the build command to `pnpm db:migrate && pnpm build` or by running `pnpm db:migrate` from CI before promoting.

## Roadmap

1. ✅ Setup, Neon + Drizzle schema + migrations + seed, auth & roles, i18n + RTL skeleton
2. Catalogue, pricing engine, packs, checkout (COD + transfer/D17 receipt)
3. Design brief, proofs, comments, approval, deposit, status workflow + notifications
4. Digital menu module + public menu page + subscriptions
5. Short links, QR/NFC generation, scan stats
6. Admin dashboard, reports, polish, tests
