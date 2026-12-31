# AuditArr

> Persistent notification audit trail for your *arr applications. Inspired by ntfy.sh with SQLite persistence.

---

[![CI](https://github.com/richipargo/auditarr/actions/workflows/ci.yml/badge.svg)](https://github.com/richipargo/auditarr/actions/workflows/ci.yml)
[![Release](https://github.com/richipargo/auditarr/actions/workflows/release.yml/badge.svg)](https://github.com/richipargo/auditarr/actions/workflows/release.yml)
[![Docker Build & Publish](https://github.com/richipargo/auditarr/actions/workflows/docker.yml/badge.svg)](https://github.com/richipargo/auditarr/actions/workflows/docker.yml)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr-available-blue)](https://github.com/richipargo/auditarr/pkgs/container/auditarr)

---

## Features

- **ntfy.sh-compatible ingestion** - Accepts headers, query parameters (including Sonarr's built-in ntfy provider), JSON bodies on `/api/{topic}`, and standard ntfy root JSON publishing on `POST /api` (Portabase's ntfy channel) and `POST /` (Apprise `ntfy://` / `ntfys://` clients such as Shelfmark)
- **Native webhooks** - Dedicated `/api/webhooks/sonarr`, `/api/webhooks/radarr`, `/api/webhooks/prowlarr`, `/api/webhooks/zerobyte`, `/api/webhooks/portabase`, `/api/webhooks/shelfmark`, and generic webhook endpoints extracting quality, size, release group, custom formats, indexer categories/flags, posters/fanart, IMDb/TMDb/TVDb links, backup summaries, database/audit events, and book request metadata automatically, while preserving the original JSON payload under `metadata.rawPayload` (capped at 128 KB with truncation fallback) for collapsible inspection in the message modal
- **Persistent SQLite storage** - Powered by NuxtHub (`@nuxthub/core`), Drizzle ORM, and `@libsql/client` with WAL mode enabled
- **Search, filter & URL-synced views** - Filter by topic, priority, exact tag, full-text search, and inclusive date range with pagination and shareable URLs
- **Live SSE updates** - Real-time notifications in the dashboard via `/api/stream` with pause/resume toggle and manual refresh
- **Retention & deletion** - Single/bulk delete APIs, UI confirmation flows, and scheduled daily retention pruning (`db:prune`)
- **Export & upstream relay** - Download filtered results as JSON or RFC 4180 CSV, and optionally forward persisted messages to an upstream ntfy server
- **Multi-platform Docker** - `amd64` and `arm64` images with `/api/health` readiness check

---

## Quick Start

### Using Docker (Recommended)

```bash
docker compose up -d
# Access at http://localhost:3000
```

### Using npm

```bash
npm install
npm run dev

# Production build & preview
npm run build
npm run preview
```

---

## Docker Deployment

NuxtHub stores the SQLite database at `/app/data/db/sqlite.db` inside the container, so mount your persistent volume at `/app/data`. The production image uses `node:26-bookworm-slim` with a standalone `_hub_migrations`-compatible migration runner (`scripts/migrate.mjs`) and bundled offline icons.

```bash
docker run -d \
  --name auditarr \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  ghcr.io/richipargo/auditarr:latest
```

### Releases & Versioning

AuditArr uses [release-please](https://github.com/googleapis/release-please) (`.github/workflows/release.yml`, `release-please-config.json`, `.release-please-manifest.json`) with Conventional Commits, starting at `0.1.0`:

1. Commits pushed to `main` automatically open/update a **Release PR** that bumps `package.json`, `package-lock.json`, `.release-please-manifest.json`, and `CHANGELOG.md`.
2. Merging the Release PR creates the `vX.Y.Z` Git tag and GitHub Release, then invokes `.github/workflows/docker.yml` directly to publish the multi-arch GHCR image.
3. GitHub repository setting required: **Settings -> Actions -> General -> Workflow permissions -> Allow GitHub Actions to create and approve pull requests**.

Image tags published to `ghcr.io/richipargo/auditarr`:

- `:X.Y.Z`, `:X.Y`, `:X` (for `X >= 1`), and `:latest` for stable releases
- `:main` and `:sha-<short>` for pushes to `main`

The release version and commit SHA are embedded into each Docker image via `APP_VERSION` / `APP_COMMIT` build arguments, OCI labels (`org.opencontainers.image.version`, `org.opencontainers.image.revision`), `GET /api/health` (`version`), and the UI footer.

---

## Usage

### Publish via ntfy.sh-compatible API

```bash
# Basic message
curl -d "Server backup completed" http://localhost:3000/api/backup

# With headers
curl -X POST http://localhost:3000/api/sonarr \
  -H "X-Title: Episode Downloaded" \
  -H "X-Priority: 5" \
  -H "X-Tags: sonarr,download,tv" \
  -d "Young Sheldon S06E05 has been downloaded"

# With JSON body
curl -X POST http://localhost:3000/api/radarr \
  -H "Content-Type: application/json" \
  -d '{"title":"Movie Downloaded","message":"Inception (2010)","priority":4,"tags":["movie","4k"]}'
```

### Configure Sonarr/Radarr/Prowlarr

1. Go to **Settings -> Connect**
2. Choose either:
   - **Webhook** (recommended for rich posters, custom formats, indexer categories/flags & external IDs): `http://your-auditarr-server:3000/api/webhooks/sonarr` (or `radarr` / `prowlarr`)
   - **ntfy**: `http://your-auditarr-server:3000/api/sonarr` (or `radarr` / `prowlarr`)
3. If auth is enabled, configure **Bearer** token, `?auth=<token>`, or **HTTP Basic** auth (`username:password`, or empty username / `tk` with token as password)
4. Test and save

Prowlarr webhook events supported natively: `Grab` (release title, indexer, requesting app `source`, categories, genres, indexer flags, size, trigger, host, download client), `Health`, `HealthRestored`, `ApplicationUpdate`, and `Test`.

### Configure Zerobyte

1. Add your AuditArr origin (e.g. `http://your-auditarr-server:3000`) to Zerobyte's `WEBHOOK_ALLOWED_ORIGINS` environment variable and restart Zerobyte.
2. Choose one of:
   - **Generic Webhook destination** (recommended for structured backup metadata): set URL to `http://your-auditarr-server:3000/api/webhooks/zerobyte`, method `POST`, content type `application/json`, enable **Use JSON Template** with Title Key `title` and Message Key `message`, and optionally add `Authorization: Bearer <token>`.
   - **Pre/Post-backup lifecycle webhooks** (per backup job under **Advanced**): point **Pre-backup webhook** and/or **Post-backup webhook** at `http://your-auditarr-server:3000/api/webhooks/zerobyte` with empty body (sends `backup.pre` / `backup.post` JSON).
   - **Built-in ntfy destination**: set **Server URL** to `http://your-auditarr-server:3000` and **Topic** to `api/zerobyte` (optionally set **Access token** or Basic Auth).

### Configure Portabase

1. Go to **Notifications -> Channels** and create a channel using either:
   - **Webhook** (recommended for structured database, agent, and audit metadata): set **Webhook URL** to `http://your-auditarr-server:3000/api/webhooks/portabase` and optionally add custom header `Authorization: Bearer <token>`.
   - **ntfy**: set **Server URL** to `http://your-auditarr-server:3000/api` (AuditArr accepts standard ntfy root JSON publishing with `"topic"` in the body), **Topic Name** to `portabase`, and optionally configure **Access Token** or Basic Auth.
2. Send a test notification and save.

### Configure Shelfmark

Shelfmark dispatches notifications via Apprise URLs under **Settings -> Notifications**:

1. **Global Notifications (recommended)** via Apprise JSON webhook:
   - `json://your-auditarr-server:3000/api/webhooks/shelfmark` (use `jsons://` for HTTPS)
   - With Bearer token auth: `json://your-auditarr-server:3000/api/webhooks/shelfmark?+Authorization=Bearer%20<token>`
   - With Basic auth: `json://user:pass@your-auditarr-server:3000/api/webhooks/shelfmark` (or `json://:token@...`)
2. **Global or Personal User Routes** via Apprise ntfy (posts JSON directly to AuditArr's root `POST /`):
   - `ntfy://your-auditarr-server:3000/shelfmark` (or `ntfys://auditarr.example.com/shelfmark-{User}` for per-user routes)
   - Note: Shelfmark restricts **personal** user routes to publicly resolvable hosts; LAN/private AuditArr instances should be configured under **Global Notifications** or **Default Routes for Users**.

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/` | Standard ntfy.sh root JSON publish (`{ "topic": "...", "message": "...", ... }`; supports Apprise `ntfy://` clients such as Shelfmark) |
| `POST` | `/api` | Standard ntfy.sh root JSON publish (`{ "topic": "...", "message": "...", ... }`; supports Portabase's ntfy provider) |
| `POST` | `/api/{topic}` | Publish ntfy.sh-compatible message to a topic (normalizes topic to lowercase; returns persisted `MessageResponse`) |
| `POST` | `/api/webhooks/{source}` | Ingest native Sonarr, Radarr, Prowlarr, Zerobyte, Portabase, Shelfmark, or generic homelab webhook JSON payloads |
| `GET` | `/api/{topic}` | Get messages for a topic (`limit` 1-500 default `100`, `offset` >= 0) |
| `GET` | `/api/topics` | List all unique topic names |
| `GET` | `/api/tags` | List all distinct tags |
| `GET` | `/api/stats` | Get SQL-aggregated dashboard breakdown (`?range=24h\|7d\|30d\|all`) |
| `GET` | `/api/messages` | Get filtered, paginated messages and SQL-aggregated stats |
| `PATCH` | `/api/messages/{id}` | Acknowledge or reopen a High/Urgent (`priority >= 4`) alert (`{ "acknowledged": true\|false }`) |
| `PATCH` | `/api/messages` | Bulk acknowledge/reopen High/Urgent (`priority >= 4`) alerts by `ids`, `topic`, `minPriority`, or `all: true` |
| `DELETE` | `/api/messages/{id}` | Delete a single message |
| `DELETE` | `/api/messages` | Bulk delete by `?topic=`, `?olderThanDays=`, JSON `{ "ids": [...] }`, or `?all=true` |
| `GET` | `/api/stream` | Live Server-Sent Events stream (`connected`, `message`, `updated`, `deleted`, `ping`; optional `?topic=`) |
| `GET` | `/api/export` | Export filtered messages as `format=json` or `format=csv` (up to `10000` rows) |
| `GET` | `/api/health` | Always-public health and SQLite readiness check (`200` / `503`) |

### `GET /api/messages` Query Parameters & Response

- `topic` - Filter by topic name (case-insensitive; `'all'` disables filter)
- `priority` - Exact priority (`1`-`5`)
- `minPriority` - Minimum priority (`1`-`5`, e.g. `4` for High & Urgent)
- `tag` - Case-insensitive exact tag match (via SQLite `json_each`)
- `search` - Search in message content, topic, title, and tags
- `startDate` / `endDate` - Inclusive ISO date/datetime bounds (date-only `YYYY-MM-DD` expands to full UTC day)
- `acknowledged` - Filter by acknowledgment state (`true` for acknowledged alerts; `false` for unacknowledged High/Urgent `priority >= 4` alerts)
- `limit` (`1`-`500`, default `50`) and `offset` (`>= 0`, default `0`)

Response shape:
```json
{
  "messages": [],
  "total": 0,
  "limit": 50,
  "offset": 0,
  "highPriorityCount": 0,
  "recentCount": 0
}
```

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST` | `0.0.0.0` | Server host binding |
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `production` | Node.js environment |
| `AUDITARR_API_TOKEN` | _(unset)_ | Optional Bearer/`?auth=`/Basic-password token (`NUXT_API_TOKEN` also supported) |
| `AUDITARR_BASIC_USER` | _(unset)_ | Optional HTTP Basic auth username (`NUXT_BASIC_USER`) |
| `AUDITARR_BASIC_PASSWORD` | _(unset)_ | Optional HTTP Basic auth password (`NUXT_BASIC_PASSWORD`) |
| `AUDITARR_PROTECT_READS` | `false` | Require configured auth on read endpoints too (`/api/health` stays public) |
| `AUDITARR_RETENTION_DAYS` | `0` | Prune messages older than N days during daily `db:prune` (`0` = disabled) |
| `AUDITARR_MAX_MESSAGES` | `0` | Retain only the newest N messages during daily `db:prune` (`0` = disabled) |
| `AUDITARR_UPSTREAM_URL` | _(unset)_ | Optional upstream ntfy base URL to relay persisted messages |
| `AUDITARR_UPSTREAM_TOKEN` | _(unset)_ | Optional Bearer token for upstream ntfy |
| `AUDITARR_UPSTREAM_USER` | _(unset)_ | Optional Basic auth username for upstream ntfy |
| `AUDITARR_UPSTREAM_PASSWORD` | _(unset)_ | Optional Basic auth password for upstream ntfy |
| `AUDITARR_UPSTREAM_TOPICS` | _(all)_ | Comma-separated topic allowlist for relay |
| `AUDITARR_UPSTREAM_MIN_PRIORITY` | `0` | Minimum priority (`0`–`5` or `min`/`low`/`default`/`high`/`urgent`/`critical`) for upstream ntfy relay (`0` = all) |
| `AUDITARR_UPSTREAM_TIMEOUT_MS` | `5000` | Upstream relay timeout in milliseconds |
| `AUDITARR_APPRISE_URL` | _(unset)_ | Optional Apprise API base URL (or full `/notify` / `/notify/{key}` endpoint) to relay alerts |
| `AUDITARR_APPRISE_KEY` | _(unset)_ | Optional Apprise stateful config key (appends `/notify/{key}`) |
| `AUDITARR_APPRISE_URLS` | _(unset)_ | Optional stateless Apprise target URL(s) passed in JSON body as `urls` |
| `AUDITARR_APPRISE_TAG` | _(unset)_ | Optional Apprise tag filter passed in JSON body as `tag` |
| `AUDITARR_APPRISE_TOKEN` | _(unset)_ | Optional Bearer token for Apprise API |
| `AUDITARR_APPRISE_USER` | _(unset)_ | Optional Basic auth username for Apprise API |
| `AUDITARR_APPRISE_PASSWORD` | _(unset)_ | Optional Basic auth password for Apprise API |
| `AUDITARR_APPRISE_TOPICS` | _(all)_ | Comma-separated topic allowlist for Apprise relay |
| `AUDITARR_APPRISE_MIN_PRIORITY` | `5` | Minimum priority to relay to Apprise (`5` = urgent/critical only; `0`/`all` = all) |
| `AUDITARR_APPRISE_TIMEOUT_MS` | `5000` | Apprise relay timeout in milliseconds |

### Database & Quality Commands

```bash
npm run db:generate    # Generate SQLite migrations from server/db/schema.sqlite.ts
npm run db:migrate     # Apply SQLite migrations
npm run db:seed        # Seed with example Sonarr/Radarr notifications
npm run db:prune       # Run retention pruning immediately
npm run lint           # Run ESLint
npm run typecheck      # Run nuxt typecheck
npm test               # Run Vitest (unit, api, nuxt)
npm run build          # Production build
```

---

## License

MIT
