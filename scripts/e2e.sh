#!/usr/bin/env bash
# Full E2E run on a throwaway database: migrate, seed, build, test.
#   E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/bonna_e2e pnpm e2e
set -euo pipefail
: "${E2E_DATABASE_URL:?Set E2E_DATABASE_URL to a disposable database}"
export DATABASE_URL="$E2E_DATABASE_URL" DATABASE_URL_UNPOOLED="$E2E_DATABASE_URL" SEED_FORCE=1
export AUTH_RATE_LIMIT_RELAXED=1
export NEXT_PUBLIC_APP_URL="http://localhost:${E2E_PORT:-3000}" BETTER_AUTH_URL="http://localhost:${E2E_PORT:-3000}"
pnpm db:migrate
pnpm db:seed
pnpm build
pnpm test:e2e "$@"
