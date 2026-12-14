# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Omnia Charity Tracking: a NestJS 11 + TypeORM + MySQL backend (repo root) and a React 19 + Vite + Tailwind 4 frontend (`frontend/`, its own `package.json`). Tracks families, visits, aid distribution, deposits (warehouses) and dashboard stats. The README.md is the stock NestJS one and BACKEND_README.md is partly inaccurate (it says "PostgreSQL or MySQL"; it is MySQL). Prose, seed data and UI text are in French.

## Commands

Quick start (see README): `npm run setup` (generates `.env` and `.env.docker` with random secrets, installs both projects), `docker compose up -d --wait mysql && npm run seed`, then `npm run dev` (API on :3000 and Vite on :5173 via concurrently).

Backend (repo root):
- `npm run start:dev`: watch mode, port 3000, all routes under the `/api` prefix.
- `npm run build`, `npm run lint` (eslint with `--fix`, so it modifies files), `npm run lint:check` (no fix, used by CI), `npm run format`.
- `npm test`; single test: `npx jest src/aid/aid.service.spec.ts` or `npx jest -t "name"`. E2E: `npm run test:e2e`. Unit specs mock repositories with `repositoryProvider(Entity)` from `src/testing/mock-repository.ts` (excluded from the build); absolute `src/...` imports are resolved by `moduleNameMapper` in the jest config. E2E (`test/security.e2e-spec.ts`) uses a dedicated `omnia_test` database on the docker MySQL, created by `test/global-setup.ts` from `MYSQL_ROOT_PASSWORD` in `.env.docker`; it asserts 401 for anonymous calls and 403 for wrong roles.
- `npm run seed` is idempotent and prints the demo logins. `npm run seed:reset` wipes and reseeds. `npm run seed:fake-data` generates faker data. `npm run start:full` chains fake-data, timeline simulation, visit sync, city-boundary backfill and start:dev.
- Other scripts in `src/scripts/` (`create:admin`, `create:test-users`, `sync:visits`, `simulate:timeline`, `backfill:boundaries`) are run through the matching npm scripts. They use `ts-node -r tsconfig-paths/register`.

Frontend (`cd frontend`): `npm run dev` (port 5173, proxies `/api` to localhost:3000), `npm run build` (`tsc -b && vite build`), `npm run lint` (oxlint; 9 known React warnings, no errors). There is no frontend test runner. Every page is loaded with `React.lazy` in `App.tsx` and wrapped by `PageBoundary` (spinner plus a reload message if a chunk fails to load).

CI (`.github/workflows/ci.yml`): backend job runs `lint:check`, `build`, `test` and `test:e2e` against a MySQL service; frontend job runs `lint` and `build`.

## Local environment

- MySQL runs through `docker compose up -d mysql` (host port **3307**; the container listens on 3306). Docker Desktop must be running.
- `.env` (git-ignored) uses `DATABASE_HOST=localhost` and `DATABASE_PORT=3307`; `scripts/setup-env.mjs` creates it with `.env.docker`, keeping the credentials identical in both. `.env.docker` uses `DATABASE_HOST=mysql`/`3306`, which only works inside the compose network (the `app` service).
- `JWT_SECRET`, `JWT_REFRESH_SECRET` and `DATABASE_PASSWORD` are required: `ConfigService` throws at startup if one is missing. `.env.docker` and `.notenv` are git-ignored.
- `OPENAI_API_KEY` is optional and used only by the chatbot.

## Architecture

- **Config is read from `process.env` directly** in `src/app.module.ts` and `src/data-source.ts`. Both accept `DATABASE_*` and fall back to Railway-style `MYSQL*` / `MYSQL_*` variables, so keep the two in sync.
- **Schema management:** `AppModule` uses `synchronize: true` with an explicit `entities` list, so a new entity must be added to that array. `src/data-source.ts` (glob entities, `src/migrations/`) is the TypeORM CLI/migration path and is separate from runtime. Migrations exist, but at runtime the schema is auto-synced.
- **`src/main.ts`** sets the global `/api` prefix and CORS `*`. It also serves `frontend/dist` statically with an SPA fallback for non-`/api` paths, so production (see `Dockerfile`: a 3-stage build of frontend, backend and a slim image) is a single process on port 3000.
- **Auth:** JWT via passport (`src/auth`). `JwtAuthGuard` and `RolesGuard` are registered globally (`APP_GUARD` in `app.module.ts`), so every route requires a valid token unless marked `@Public()`; `@Roles([UserRole.X])` (from `auth/decorators`) restricts by role. Roles are ADMIN / EMPLOYEE / USER. Request bodies are validated by a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`, set in `src/app.setup.ts`), so every DTO field needs a class-validator decorator and the frontend must only send DTO fields.
- **Domain modules** (one folder each: module, controller, service, `dto/`, `entities/`): family, visit, aid, aid-distribution, deposit, location, dashboard, user, contact, news, task, chatbot, ai-recommendation, plus admin, traceability, vulnerability and visit-plan, which have no entities of their own.
- **Vulnerability score** lives in `src/common/vulnerability-score.ts` as both an SQL fragment and a TS function. The two must stay equivalent. Family boolean flags use the existing spelling `containspupilMember`.
- **Scheduled jobs** (`@nestjs/schedule`, midnight): dashboard stats aggregation (`dashboard-cron.service.ts`, populates the `VisitAidStat` and `DepositStorageStat` entities), city boundary fetch via Nominatim (`location-cron.service.ts`), and visit status tasks (`visit/visit-tasks.service.ts`).
- **Frontend:** pages in `frontend/src/pages`, a single fetch wrapper in `frontend/src/services/api.ts` (base `VITE_API_URL` or `/api`, token in `localStorage` key `omnia_token`; a 401 clears the stored session), and auth state in `contexts/AuthContext.tsx`. Charts use Recharts and maps use Leaflet.
- **Aid recommendation** (`GET /api/ai-recommendation/:familyId`, shown in the family modal of `FamiliesPage`): `ai-recommendation/recommendation-engine.ts` is a pure scoring module (no DB, no clock). Each proposed aid type scores out of 100 from four weighted factors (need 40, vulnerability 20, aid already received 25, depot stock 15), and every factor returns its weight, contribution and a French reason. The service only loads data: a family's history comes from `distribution.family`, or from its visits when the distribution has no family (the seed never sets `family`). `FamilyService.recommendAidDistribution` (`/family/:id/aid-recommendation`) is an older rule-based version that nothing calls.
- **API shape:** the frontend depends on the dashboard response shapes (`/dashboard/stats` fields such as bucket/visitCount). Check `frontend/src/services/api.ts` and `frontend/src/types` before changing them. `api-endpoints.txt` and `docs/exposed-entities.md` list the endpoints and entities.
