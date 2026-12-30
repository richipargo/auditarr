# Agent Instructions

## Project Overview

AuditArr is a message audit trail application built with **Nuxt 4** and **@nuxt/ui v4** that implements an ntfy.sh-compatible API for receiving notifications from Sonarr, Radarr, and other *arr applications. Messages are persisted in SQLite via **@nuxthub/core**, **Drizzle ORM**, and **@libsql/client** with Zod v4 runtime validation.

## Technology Stack

- **Nuxt 4** - Full-stack Vue framework (`app/` directory structure)
- **@nuxt/ui v4** - UI component library (built on Reka UI & Tailwind CSS v4)
- **@nuxthub/core** - Local SQLite database management (`hub: { db: 'sqlite', dir: 'data' }`)
- **Drizzle ORM** - Type-safe database toolkit
- **@libsql/client** - SQLite/libSQL driver (local DB stored at `data/db/sqlite.db`)
- **Zod v4** - Runtime validation and shared TypeScript types
- **Vitest** - Unit, API integration, and Nuxt component test runner

## Development Commands

```bash
npm run dev              # Start development server on http://localhost:3000
npm run build            # Build for production
npm run preview          # Preview production build
npm run lint             # Run ESLint (enforces semicolons)
npm run lint:fix         # Auto-fix ESLint issues
npm run typecheck        # Run nuxt typecheck
npm test                 # Run all Vitest projects (unit, api, nuxt)
npm run test:watch       # Run tests in watch mode
npm run test:coverage    # Run tests with V8 coverage
npm run test:unit        # Run pure unit tests (test/unit/)
npm run test:api         # Run API integration tests (test/api/)
npm run test:nuxt        # Run Nuxt component tests (test/nuxt/)
npm run db:generate      # Run `nuxt db generate` (never write migrations manually)
npm run db:migrate       # Run `nuxt db migrate`
npm run db:seed          # Run `nuxt task run db:seed` (server/tasks/seed.ts)
```

Note: set `NUXT_TELEMETRY_DISABLED=1` in non-interactive shells if `nuxt prepare` has not run yet.

## Docker Deployment

- `Dockerfile` uses a multi-stage `node:22-bookworm` build with `WORKDIR /app`.
- NuxtHub resolves `hub: { db: 'sqlite', dir: 'data' }` to `<rootDir>/data/db/sqlite.db` (`/app/data/db/sqlite.db` in Docker).
- `docker-compose.yml` mounts `./data:/app/data` and `entrypoint.sh` creates/chowns `/app/data/db`, runs `gosu node npx nuxt db migrate`, then execs `gosu node node .output/server/index.mjs`.
- Dev-only modules are loaded only when installed (`@nuxt/eslint` is loaded whenever installed so `nuxt prepare` generates `.nuxt/eslint.config.mjs`; `@nuxt/a11y` and `@nuxt/test-utils/module` are also skipped when `NODE_ENV=production`).
- `drizzle-orm`, `@libsql/client`, `consola`, `@iconify-json/lucide`, and `@iconify-json/simple-icons` are runtime `dependencies`.

## Architecture

### Database (`server/db/`)

- Schema: `server/db/schema.sqlite.ts` (`messages` table with autoincrement integer `id`, `topic`, `message`, `title`, `priority`, `tags`, `click`, `icon`, `actions`, `metadata`, `event`, integer timestamp `createdAt`, plus topic/createdAt/priority indexes).
- Migrations: `server/db/migrations/sqlite/` (managed exclusively via `npx nuxt db generate` and `npx nuxt db migrate`).
- Do **not** create a manual `drizzle.config.ts`; NuxtHub generates `.nuxt/hub/db/drizzle.config.ts`.
- Access the DB with `import { db, schema } from '@nuxthub/db'`.
- Seed task: `server/tasks/seed.ts` (Nitro task `db:seed`).

### Validation & Utilities (`server/schemas/`, `server/utils/`)

- `server/schemas/message.ts` exports `actionSchema`, `richMetadataSchema` (including poster/fanart and IMDb/TMDb/TVDb/Trakt fields), `messageMetadataSchema`, `messageResponseSchema`, `messagesArraySchema`, `messagesPageSchema`, `topicsArraySchema`, `messageFiltersSchema`, `topicMessagesQuerySchema`, and inferred TS types.
- `server/utils/messages.ts` converts DB rows to `MessageResponse` (integer `id` -> string, `createdAt` -> ISO `time`, JSON fields parsed safely).
- `server/utils/ntfy.ts` handles topic normalization, strict priority parsing, case-insensitive headers/query params/JSON bodies, inclusive UTC date range bounds, and optional bearer/`?auth=` token verification (`AUDITARR_API_TOKEN` / `NUXT_API_TOKEN`).

### API Endpoints (`server/api/`)

All handlers import H3 helpers explicitly from `'h3'` so they can run directly in Node-environment API integration tests.

- **`POST /api/[topic]`** - ntfy.sh-compatible ingestion:
  - Optional auth check (`401` when `AUDITARR_API_TOKEN` / `NUXT_API_TOKEN` is set and missing/invalid).
  - Normalizes topic to lowercase (`400` if invalid); enforces 1 MB body cap (`413`).
  - Accepts raw text body, query params (case-insensitive), or `application/json` payloads.
  - Validates with Zod (`400` on validation/JSON errors, `500` only on unexpected errors).
  - Inserts via `.returning()` and returns the persisted `MessageResponse` JSON object (not `"OK"`).
- **`GET /api/[topic]`** - Returns `MessageResponse[]` for a normalized topic ordered by `createdAt DESC, id DESC`, accepting `limit` (1-500, default 100) and `offset` (>= 0).
- **`GET /api/topics`** - Returns sorted unique topic names (`string[]`).
- **`GET /api/messages`** - Returns `MessagesPage` (`{ messages, total, limit, offset, highPriorityCount, recentCount }`):
  - Filters: `topic` (case-insensitive; `'all'` disables filter), `search`, `startDate`, `endDate` (date-only `YYYY-MM-DD` expands to `00:00:00.000Z` / `23:59:59.999Z`), `limit` (1-500, default 50), `offset` (>= 0).
  - `highPriorityCount` and `recentCount` are SQL-aggregated across all rows matching the active filters.

### Frontend (`app/`)

- `app/app.vue` uses `UHeader` with `#title` (brand link) and `#body` (mobile navigation), plus `UMain` and `UColorModeButton`.
- `app/utils/topicIcons.ts` maps topics to `simple-icons`/`heroicons`/`lucide` icons and strictly semantic Nuxt UI v4 colors (`primary`, `secondary`, `success`, `info`, `warning`, `error`, `neutral`).
- `app/components/MessageTable.vue` uses typed `TableColumn<MessageResponse>[]` with `UTable`, semantic priority dots, and shows title + truncated preview (or truncated body once when untitled).
- `app/components/MessageModal.vue` uses `UModal` (`#content`), semantic colors, rich media metadata (including `customFormatScore: 0` and partial season/episode formatting), working image error filtering, external links (IMDb/TMDb/TVDb/Trakt), and interactive `http` action execution with toast feedback.
- `app/utils/api.ts` and `app/composables/useMessages.ts` handle Zod-validated API fetches with out-of-order response guarding.
- `app/pages/messages.vue` provides debounced search, filters, error alert with retry, SQL-aggregated stats, and `UPagination`.

### Testing Strategy (`vitest.config.ts`)

1. **`unit`** (`test/unit/**/*.{test,spec}.ts`, Node env) - Pure utilities (`messages`, `ntfy`, `topicIcons`).
2. **`api`** (`test/api/**/*.{test,spec}.ts`, Node env) - Real HTTP handler integration tests over an in-memory libSQL database loaded with `server/db/migrations/sqlite/*.sql`.
3. **`nuxt`** (`test/nuxt/**/*.{test,spec}.ts`, Nuxt env) - Component tests (`MessageTable`, `MessageModal`).

### Code Style

- ESLint enforces semicolons (`semi: ['error', 'always']`).
- Never use raw Tailwind color names in Nuxt UI component `:color` props; use the 7 semantic colors.
