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

## Back-office (`/admin`)

| Page | What |
| --- | --- |
| Dashboard | Receipts to verify, orders to design / awaiting client / to print, expiring subscriptions, scans, balances due |
| Orders | Status workflow, proofs, payments, **production sheet PDF** (`/api/orders/[id]/production-sheet`, staff only) |
| Products / Packs | Full CRUD: price tiers, options, images. A pack priced at or above the sum of its components is refused and deactivated |
| Delivery | Flat fee per governorate |
| Clients, Restaurants, Subscriptions, Links & QR | Directory and management |
| Reports | Revenue by month (cash in vs booked), top products, receivables, **CSV export** of payments (`;` separator, BOM, decimal comma) |
| Settings | Deposit %, extra-revision fee, bank / D17 / WhatsApp details, digital-menu plan prices |

Admins see everything; designers only see the order queues.

## Scheduled jobs

`vercel.json` runs `/api/cron/renewal-reminders` daily (07:00 UTC). It emails restaurant owners 14, 7 and 1 days before their menu subscription ends (once per threshold, logged in `notification_log`). Free trials get their own e-mail 3 and 1 days before they end. Set `CRON_SECRET` in Vercel; without it the route returns 404.

## Self-serve sign-up and free trial

A signed-up client can create one restaurant from `/compte` (`MAX_SELF_SERVE_RESTAURANTS` in `src/lib/trial.ts`; more need staff).
The first one starts a 14-day **premium** trial (`subscriptions.trial = true`, no grace period), once per client
(`clients.trial_used_at`). The owner page shows the days left and plan prices with a WhatsApp link to subscribe;
staff record the payment with the usual renew form, which turns the trial row into a paid subscription that
continues after the trial end. Public prices: `/tarifs` (live from the `menu_plans` setting).

`/api/cron/order-alerts` runs every minute: orders still `pending` after the restaurant's "alert after" delay (Tables → settings, `ordering.alertAfterMinutes`, default 2, 0 = off) trigger one email to the owner plus a web push to opted-in board devices (once per order, deduped in `notification_log`; orders older than 3 h are ignored). **Plan limit:** Vercel Hobby only accepts daily crons (a `* * * * *` schedule fails the deploy); Pro allows every minute. On Hobby, remove that entry from `vercel.json` and call the URL every minute from an external scheduler (cron-job.org, GitHub Actions…) with `Authorization: Bearer $CRON_SECRET`.

## Staff board alerts (PWA + web push)

The orders board (`/compte|admin/restaurants/[id]/commandes`) links a per-restaurant web app manifest (`/api/restaurants/[id]/board-manifest`), so "Install" opens straight on that board. `public/board-sw.js` only handles `push` and `notificationclick` (no fetch handler, nothing cached). On the board: "Enable notifications" (per device, stored in `push_subscriptions`), "Keep screen on" (Screen Wake Lock) and connection lost / restored banners. Pushes go out after the response (`after()`) for new orders and waiter / bill requests; 404/410 subscriptions are deleted. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (generate with `pnpm exec web-push generate-vapid-keys`) and `VAPID_SUBJECT` (`mailto:…`); without them push is silently off. iOS needs the board added to the home screen (iOS 16.4+).

## Admin accounts

`pnpm tsx scripts/make-admin.ts you@example.com` promotes an existing user; add `"Full Name" password` to create a new admin. It uses whatever `DATABASE_URL` points to.

## Testing

- `pnpm test`: unit tests (pricing, state machine, subscriptions, QR decoding, CSV).
- `E2E_DATABASE_URL=postgres://.../bonna_e2e PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm e2e`: migrates, seeds and builds a **disposable** database, then runs Playwright (order flow, menus, links, back-office). Stop any running `next start` first, otherwise it will be reused.

## Compliance note

QR codes that lead to a Google review page must not gate reviews (no filtering of unhappy customers, no incentives). Bonna links go straight to the review form.

## Roadmap

All six phases are implemented.

## Menu design studio

Owners (standard/premium) and staff restyle the public menu from **Design** on the restaurant page:
brand colours, heading/body fonts, layout (list, cards, grid, compact), corner radius, header, category
navigation, photo shape, price style, density and an announcement banner, with a live phone preview.
Design templates (predefined or your own) are stored in the `templates` table (`kind = 'theme'`).
The public page is still statically generated; its look is driven by `--m-*` CSS variables and `data-m-*`
attributes (`src/lib/menu-theme.ts`, `src/app/m/[slug]/[[...lang]]/menu.css`). Text/background contrast is
enforced on save. Seed predefined templates with `pnpm db:templates`.

## Menu content sections

The **Contenu** tab manages three public-menu sections (standard and premium plans, staff always): daily specials
(per weekday, hidden client-side outside their days using Tunisian time), an "about us" text per language with a
picture, and a gallery of up to 12 photos. Menu items can carry a photo on standard and premium plans, set directly
in the item dialog (also when creating the item).

## Restaurant team (staff accounts)

Owners add waiters and managers from the **Équipe** tab of the restaurant page (`restaurant_members`: userId,
restaurantId, role `waiter|manager`, active). It is a per-restaurant membership, not a global role: these
accounts stay `client` and get nothing from `restaurantViewAccess` / `restaurantEditAccess`, so billing,
design, links, menu editing and other restaurants are out of reach. Operations use `restaurantOpsAccess`
(`src/server/team.ts`) with the capability matrix in `src/lib/team.ts`: waiters get the board (tabs, service
requests, status changes, new orders); managers also get dish availability and stats. Team members land on
`/compte/service/[id]` after sign-in.

The owner sets the initial password (8+ characters) and can reset it, deactivate (signs the tablet out) or
remove the member. Members without an e-mail sign in with their phone number, mapped to a reserved
`<phone>@phone.bonna.invalid` login. Orders entered from the board ("New order") reuse the diner price/tab
core (`src/server/order-core.ts`), start `accepted`, record `createdByUserId`, and work while diner ordering
is paused (plan must include ordering). Order, tab, availability and team actions are written to `audit_log`
with `restaurantId` and listed on the team tab (not in the back-office journal).
