# Orders v1 — build plan (for a fresh chat)

## Paste this to start the new chat
> Read `docs/orders-v1-plan.md` and `AGENTS.md`, then build Orders v1 exactly as the plan says, in the order given.
> Work on branch `ccr-078ec4c7-ybo27h`; at the end run lint, typecheck, unit and e2e tests, run
> `git grep npg_`, commit, push to that branch and to `main`. Do NOT run Neon migrations until I ask.

## Context (what exists)
Bonna = Tunisian print + digital QR menu business. Next.js 16 App Router, TypeScript, Drizzle on Neon Postgres
(generate + migrate, never push), Better Auth (roles admin / designer / client), Tailwind + shadcn, next-intl
(fr default, ar RTL, en; public menus also de/it/ru via `src/lib/menu-i18n.ts`), Zod 4, Vercel
(https://bonna-sigma.vercel.app). Money = integer millimes, shown "12,500 DT" via `src/lib/money.ts`.
Restaurants belong to clients; each has a menu, design, links, subscription (plans basic/standard/premium in
`src/lib/menu-plans.ts`). Public menu = `src/app/m/[slug]/[[...lang]]/page.tsx` (ISR 3600 s, revalidated on edit).
Owner pages `/compte/restaurants/[id]/*`, staff pages `/admin/restaurants/[id]/*`, shared views in
`src/components/restaurants/pages.tsx` (tabs via `TabsNav`). Server-action pattern: see `src/server/actions/menu-content.ts`
(`withEdit`, `restaurantEditAccess`). i18n merge helper: `python3 scripts/i18n/merge.py patch.json`.

## Scope
IN: dine-in (table QR) and takeaway orders from the public menu; table "tabs"; order statuses; staff live board;
service requests (call waiter / ask bill); table QR sheet PDF; ordering settings; pause switch.
OUT (later): delivery, online payment (Konnect/Flouci/Paymee), POS integration, promo codes, printer tickets,
per-restaurant staff accounts (v1: owner/admin/designer log in on the tablet), WhatsApp Business API.

## Decisions already made
- Cash / pay at counter only. Staff close the tab and record cash | card terminal | other.
- Each table has a label ("7", "Terrasse 3") and an area. QR carries a random unguessable token, never the number.
- A table has at most one open **tab** (session). All orders of a table go to it; stale tabs (> 12 h) auto-close on next order.
- New dine-in orders start `pending` and need staff acceptance (default on; setting `requireAcceptance`).
- Ordering is a plan feature: add `ordering` to `PLAN_FEATURES` (premium only; one-line change if pricing differs).
- Prices are recomputed server-side from the DB at order time; client prices are never trusted. Time prices
  (lunch/dinner, Africa/Tunis) must be applied the same way the public page does.
- Never hold customer money; no card data anywhere.

## Data model (migration 0006, generate only)
- `restaurant_tables`: id, restaurantId, label, area?, token (unique, random 10+ chars), active, position, timestamps, deletedAt.
- `table_sessions` (tabs): id, restaurantId, tableId, status open|closed, openedAt, closedAt, paymentMethod cash|card|other|auto, closedByUserId?.
  Partial unique index: one open session per table.
- `menu_orders`: id, restaurantId, seq (per-restaurant counter, shown "#42"), kind dine_in|takeaway, tableId?, sessionId?,
  status (enum below), customerName?, customerPhone? (required for takeaway), note?, locale, totalMillimes,
  pickupAt? (takeaway), rejectReason/cancelReason?, status timestamps (acceptedAt, readyAt, servedAt, cancelledAt), createdAt.
- `menu_order_items`: orderId, menuItemId?, name (snapshot in order locale), priceMillimes (snapshot), quantity, note?.
- `service_requests`: id, restaurantId, tableId, sessionId?, kind waiter|bill, status open|done, createdAt, doneAt.
- `restaurants.ordering` jsonb: { enabled, dineIn, takeaway, paused, requireAcceptance, prepMinutes }.
- Indexes on (restaurantId, status, createdAt) and (sessionId).

## Status machine (pure function in `src/lib/menu-orders.ts` + unit tests)
`pending → accepted | rejected` · `accepted → preparing | ready | cancelled` · `preparing → ready | cancelled` ·
`ready → served` (dine-in: brought to table; takeaway: handed over). `rejected`, `cancelled`, `served` are final.
Every transition stamps a timestamp; reject/cancel needs a reason; only staff of that restaurant may transition.

## Server code
- `src/server/orders.ts`: queries (board by status, open tabs with totals, order by id for tracking).
- `src/server/actions/orders.ts`: `placeOrder` (public; zod; honeypot; rate limit per table/phone/IP via DB counts;
  rejects when paused/closed/plan lacks ordering/subscription expired; recompute prices; create/attach tab),
  `setOrderStatus`, `closeTab`, `moveTab`, `requestService` (public, dedupe open request), `resolveService`.
- `src/server/actions/tables.ts`: create/rename/reorder/disable table, regenerate token, save ordering settings.
- `GET /api/m/[slug]/ordering?t=<token>` (no-store): { open, paused, tableLabel } so the ISR page can show live state.
- `GET /api/restaurants/[id]/board` (auth, no-store) for polling.
- Access: reuse `restaurantViewAccess` / staff checks; add tenant-scoping tests (a user must never read or change
  another restaurant's tables or orders).

## Staff UI
New tabs on the restaurant pages: **Orders** (`/commandes`) and **Tables** (`/tables`), under both `/compte/...` and `/admin/...`.
- Board: columns New | In preparation | Ready, cards show "#42 · Table 7 · 3 items · 4 min", actions per status.
  Poll every ~5 s; sound alert + title counter on new `pending` (sound enabled by an explicit button); big, tablet-friendly.
- Tabs view: open tabs grouped by area, running total, "bill requested / waiter called" badges, close tab (method), move tab.
- Tables: CRUD, areas, regenerate token, **QR sheet PDF** (pdf-lib + `src/lib/qr.ts`; restaurant name, big number),
  ordering settings (enable, dine-in, takeaway, pause, prep minutes, require acceptance).

## Diner UI (public menu)
- Table token read from `?t=` (stored in sessionStorage); unknown/missing token → ask table number or choose takeaway.
- "Add" buttons on items when ordering is open; cart in localStorage per restaurant; sticky "My order · 3 · 24,500 DT" bar;
  cart sheet with quantities, item notes, order note; takeaway asks name + phone (+ pickup time).
- After submit → `/m/[slug]/o/[orderId]`: live status (poll 5 s) with the 7 statuses, items, table; buttons "Call waiter",
  "Ask for the bill". All strings in the 6 menu languages in `src/lib/menu-i18n.ts`. RTL for Arabic. Light page, mobile first.
- When ordering is off, paused, closed or not on the plan, the menu stays read-only with a short message.

## Edge cases to cover (each needs a test or explicit handling)
Paused mid-order · item became unavailable · price changed after cart built · duplicate submit (idempotency key) ·
many phones on one table · QR token regenerated · closed tab can't receive orders · stale tab auto-close ·
photographed QR ordering from elsewhere (acceptance + rate limit) · takeaway without phone · empty cart ·
huge quantities/amounts (caps) · plan downgrade / subscription expiry · cross-tenant access attempts · RTL layout.

## i18n
Staff strings: add namespace `orders` + restaurant tab labels to fr/ar/en via `scripts/i18n/merge.py` (keeps parity).
Diner strings: 6 languages in `src/lib/menu-i18n.ts` (fr/ar/en/de/it/ru).

## Tests and gate
- Unit: status machine, price recompute, token generation, plan gating.
- E2E: use **Dar Yasmine** (premium, no visual snapshots). Do NOT change Café El Medina's data (visual baselines).
  Flow: owner creates tables → diner scans table QR → orders → staff accepts → ready → served → closes tab; takeaway flow;
  paused state; cross-tenant denial. Run via `scripts/e2e.sh` with
  `E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/bonna_e2e` and `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`
  (start Postgres with `service postgresql start`; kill stale `next-server` first).
- Finish with `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, e2e, `git grep npg_`, commit (trailers below),
  push to `ccr-078ec4c7-ybo27h` and `main`.

## Rules to keep
- Neon connection string only in gitignored `.env`; never print or commit it; migrations on Neon only when asked
  (`env -u DATABASE_URL -u DATABASE_URL_UNPOOLED pnpm db:migrate`).
- `"use server"` files export only async functions. Run `npx next typegen` after adding routes.
- No PRs unless asked. Commit trailers:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: <session url>`.

## Suggested order of work
1. Error tracking hook-up (ERROR_WEBHOOK_URL / Sentry) so lost orders are visible — needs the user's account.
2. Schema + status machine + unit tests.
3. Server actions + tenant-scoping tests.
4. Tables page + QR sheet PDF + settings.
5. Diner cart and order tracking page.
6. Staff board + tabs + sound.
7. i18n, e2e, gate, commit, push. Then ask the user before migrating Neon.
