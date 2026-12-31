# Agent Instructions

## Project Overview

AuditArr is a message audit trail application built with **Nuxt 4** and **@nuxt/ui v4** implementing an ntfy.sh-compatible API and native `*arr` webhook ingestion backed by SQLite via **@nuxthub/core**, **Drizzle ORM**, and **@libsql/client** with Zod v4 validation.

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
npm run test:nuxt        # Run Nuxt component/page/composable tests (test/nuxt/)
npm run db:generate      # Run `nuxt db generate` (never write migrations manually)
npm run db:migrate       # Run `nuxt db migrate`
npm run db:seed          # Run `nuxt task run db:seed` (server/tasks/seed.ts)
npm run db:prune         # Run `nuxt task run db:prune` (server/tasks/prune.ts)
```

Note: set `NUXT_TELEMETRY_DISABLED=1` in non-interactive shells if `nuxt prepare` has not run yet.

## Docker Deployment

- `Dockerfile` uses a multi-stage build (`node:26-bookworm` `builder` and `target-output` on `$BUILDPLATFORM`, `node:26-bookworm-slim` `runner`) with `WORKDIR /app` and no root `node_modules` in the runner stage.
- `Dockerfile` accepts `APP_VERSION` and `APP_COMMIT` build args (baking them into Nuxt `runtimeConfig.public`, OCI image labels, and runner env vars — never set an empty `NUXT_PUBLIC_APP_VERSION`).
- Releases are automated with `release-please` (`.github/workflows/release.yml`, `release-please-config.json`, `.release-please-manifest.json`) starting from `0.1.0`; merging a Release PR tags `vX.Y.Z`, creates a GitHub Release, and calls `.github/workflows/docker.yml` via `workflow_call` with `release_tag`.
- Cross-builds avoid QEMU emulation of Vite/Rolldown by building once on `$BUILDPLATFORM` and swapping only `@libsql/linux-<arch>-gnu` in `target-output` when `TARGETARCH != BUILDARCH`.
- NuxtHub resolves `hub: { db: 'sqlite', dir: 'data' }` to `<rootDir>/data/db/sqlite.db` (`/app/data/db/sqlite.db` in Docker).
- `docker-compose.yml` mounts `./data:/app/data` and `entrypoint.sh` creates/chowns `/app/data/db`, runs `gosu node node /app/scripts/migrate.mjs` (`_hub_migrations`-compatible, using bundled `.output/server/node_modules/@libsql/client`), then execs `gosu node node .output/server/index.mjs`.
- `Dockerfile` `HEALTHCHECK` probes `GET /api/health`.
- Icons are bundled into the client bundle (`provider: 'none'`, `serverBundle: false`, scanning templates plus dynamic `topicIcons`), and production sourcemaps are disabled.
- Dev-only modules are loaded only when installed (`@nuxt/eslint` is loaded whenever installed so `nuxt prepare` generates `.nuxt/eslint.config.mjs`; `@nuxt/a11y` and `@nuxt/test-utils/module` are also skipped when `NODE_ENV=production`).
- `drizzle-orm`, `@libsql/client`, `consola`, `@iconify-json/lucide`, and `@iconify-json/simple-icons` are runtime `dependencies`.

## Architecture

### Database (`server/db/`, `server/plugins/`, `server/tasks/`)

- Schema: `server/db/schema.sqlite.ts` (`messages` table with autoincrement integer `id`, `topic`, `message`, `title`, `priority`, `tags`, `click`, `icon`, `actions`, `metadata`, `event`, integer timestamp `createdAt`, nullable integer timestamp `acknowledgedAt`, plus topic/createdAt/priority/acknowledgedAt indexes).
- Migrations: `server/db/migrations/sqlite/` (managed exclusively via `npx nuxt db generate` and `npx nuxt db migrate`).
- Do **not** create a manual `drizzle.config.ts`; NuxtHub generates `.nuxt/hub/db/drizzle.config.ts`.
- Access the DB with `import { db, schema } from '@nuxthub/db'`.
- `server/plugins/sqlite-wal.ts` enables SQLite `WAL` mode and `busy_timeout = 5000` (skipped in `NODE_ENV=test`).
- Tasks: `server/tasks/db/seed.ts` (`db:seed`) and `server/tasks/db/prune.ts` (`db:prune`, scheduled daily at `0 3 * * *` via `nitro.scheduledTasks`).

### Schemas & Utilities (`server/schemas/`, `server/utils/`)

- `server/schemas/message.ts`: Zod v4 schemas including `messageFiltersSchema` (`priority`, `minPriority`, `tag`, `topic`, `search`, `startDate`, `endDate`, `acknowledged`, `limit`, `offset`), `dashboardQuerySchema`, `dashboardStatsSchema`, `exportQuerySchema`, `acknowledgeMessageBodySchema`, `bulkAcknowledgeMessagesBodySchema`, `deleteMessagesQuerySchema`, `deleteMessagesBodySchema`, `healthResponseSchema`, `tagsArraySchema`, and `messagesPageSchema`.
- `server/utils/messages.ts`: DB row -> `MessageResponse` mapper.
- `server/utils/ntfy.ts`: topic normalization, strict priority parsing, case-insensitive header/query/JSON extraction (saving incoming JSON bodies under `metadata.rawPayload`, capped at 128 KB via `normalizeRawPayload`), inclusive UTC date bounds, Bearer/Basic/query auth, `verifyOptionalReadAuth`, and `sendUnauthorized`.
- `server/utils/filters.ts`: shared Drizzle SQL filter builder (`json_valid` + `json_each` exact tag matching).
- `server/utils/eventBus.ts`: in-memory pub/sub broker for SSE `message`, `updated`, and `deleted` events.
- `server/utils/relay.ts`: optional upstream ntfy and Apprise API forwarding (default `AUDITARR_APPRISE_MIN_PRIORITY=5` for urgent/critical alerts) with `X-AuditArr-Relayed: 1` loop guard, `AUDITARR_UPSTREAM_MIN_PRIORITY` threshold filter, and timeout handling.
- `server/utils/ingest.ts`: shared `persistMessage` helper (`.returning()`, live event publish, optional relay).
- `server/utils/arrWebhooks.ts`: native Sonarr, Radarr, Prowlarr (`Grab`, `Health`, `HealthRestored`, `ApplicationUpdate`, `Test`), Zerobyte (Generic Webhook notifications + `backup.pre`/`backup.post` lifecycle hooks), Portabase (`EventPayload` backup/restore/health/audit alerts), Shelfmark (Apprise JSON + structured book/audiobook request & download events), and generic webhook parsers extracting rich metadata, indexer categories/flags, posters/fanart, IMDb/TMDb/TVDb IDs, backup summaries, database/audit fields, and book details.
- `server/utils/rootPublish.ts`: shared `handleRootNtfyPublish` handler backing both `POST /api` and `POST /` for root ntfy.sh JSON publishing (Portabase ntfy and Apprise `ntfy://` clients).
- `server/utils/retention.ts`: `pruneMessages` by `retentionDays` and/or `maxMessages`.

### API Endpoints (`server/api/`)

All handlers import H3 helpers explicitly from `'h3'` for direct Node-environment testing.

- `POST /` (`server/routes/index.post.ts`) & `POST /api` (`server/api/index.post.ts`): standard ntfy.sh root JSON publish (`topic` in body; `401`, `400`, `413`, delegates to `handleRootNtfyPublish`).
- `POST /api/[topic]`: ntfy.sh-compatible ingestion (`401`, `400`, `413`, persists via `persistMessage`).
- `POST /api/webhooks/[source]`: native Sonarr/Radarr/Prowlarr/Zerobyte/Portabase/Shelfmark/generic webhook ingestion.
- `GET /api/[topic]`: topic message list (`limit`/`offset`, optional read auth).
- `GET /api/topics` & `GET /api/tags`: sorted distinct topics/tags (optional read auth).
- `GET /api/stats`: SQL-aggregated event breakdown dashboard data (`?range=24h|7d|30d|all`, optional read auth).
- `GET /api/messages`: paginated/filtered `MessagesPage` with SQL-aggregated stats (optional read auth).
- `PATCH /api/messages/[id]` & `PATCH /api/messages`: single and bulk alert acknowledgment (auth-protected when configured).
- `DELETE /api/messages/[id]` & `DELETE /api/messages`: single and bulk delete (auth-protected when configured).
- `GET /api/stream`: SSE live stream (`connected`, `message`, `updated`, `deleted`, `ping`; optional `?topic=`).
- `GET /api/export`: filtered JSON or RFC 4180 CSV download.
- `GET /api/health`: always-public DB connectivity, message count, and `version` check.

### Frontend (`app/`)

- `app/app.vue`: `UHeader` (`#title`, `#body`), `UMain`, `UColorModeButton`.
- `app/utils/topicIcons.ts`: icon mappings and strictly semantic Nuxt UI v4 `TopicColor` values.
- `app/components/MessageTable.vue`: typed `TableColumn<MessageResponse>[]` with `UTable`.
- `app/components/MessageModal.vue`: rich media/book/backup/event info, external links, working image error filtering, interactive `http` actions, collapsible **Raw JSON Payload** debug viewer with copy, and two-step inline Delete confirmation.
- `app/utils/api.ts`, `app/composables/useDashboard.ts`, & `app/composables/useMessages.ts`: Zod-validated API client, dashboard stats state, tag loading, out-of-order response guard, and single/bulk deletion helpers.
- `app/components/DashboardActivityChart.vue`: accessible stacked bar timeline chart with hover/focus readout and click-to-filter navigation.
- `app/pages/index.vue`: Event Breakdown Dashboard (`24h`/`7d`/`30d`/`All` range switcher synced to `?range=`, SSE live toggle, KPI cards with period deltas, activity timeline, topic/priority/tag breakdowns, Needs Attention & Recent Activity lists with `MessageModal`, onboarding empty state, and scrollable Setup modal).
- `app/pages/messages.vue`: topic/priority/tag/search/date filters with URL query sync, debounced search, SSE live toggle + manual refresh, Export JSON/CSV dropdown, Clear topic confirmation, error alert with retry, and `UPagination`.

### Code Style

- ESLint enforces semicolons (`semi: ['error', 'always']`).
- Never use raw Tailwind color names in Nuxt UI component `:color` props; use the 7 semantic colors.
