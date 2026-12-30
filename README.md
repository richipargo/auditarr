# AuditArr

> Persistent notification audit trail for your *arr applications. Inspired by ntfy.sh with SQLite persistence.

---

[![CI](https://github.com/richipargo/auditarr/actions/workflows/ci.yml/badge.svg)](https://github.com/richipargo/auditarr/actions/workflows/ci.yml)
[![Docker Build & Publish](https://github.com/richipargo/auditarr/actions/workflows/docker.yml/badge.svg)](https://github.com/richipargo/auditarr/actions/workflows/docker.yml)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr-available-blue)](https://github.com/richipargo/auditarr/pkgs/container/auditarr)

---

## Features

- **ntfy.sh-compatible ingestion** - Accepts headers, query parameters (including Sonarr's built-in ntfy provider), and JSON request bodies
- **Persistent SQLite storage** - Powered by NuxtHub (`@nuxthub/core`), Drizzle ORM, and `@libsql/client`
- **Multi-platform Docker** - `amd64` and `arm64` images automatically built and published
- **Search, filter & pagination** - Filter by topic, full-text search, inclusive date ranges, and SQL-aggregated statistics
- **Type-safe end-to-end** - TypeScript and Zod v4 runtime validation from database to UI
- **Sonarr/Radarr ready** - Parses rich media metadata, poster/fanart URLs, and IMDb/TMDb/TVDb/Trakt links

---

## Quick Start

### Using Docker (Recommended)

```bash
# Clone and start
docker compose up -d

# Access at http://localhost:3000
```

### Using npm

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build and preview production build
npm run build
npm run preview
```

---

## Docker Deployment

The project automatically builds and publishes Docker images to GitHub Container Registry (GHCR).

### Image Tags

- `ghcr.io/richipargo/auditarr:latest` - Latest main branch
- `ghcr.io/richipargo/auditarr:v1.0.0` - Version tag
- `ghcr.io/richipargo/auditarr:main` - Branch name

NuxtHub stores the SQLite database at `/app/data/db/sqlite.db` inside the container, so mount your persistent volume at `/app/data`.

### Example: Deploy with Docker

```bash
# Pull the latest image
docker run -d \
  --name auditarr \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  ghcr.io/richipargo/auditarr:latest
```

### Example: Deploy with Docker Compose

```yaml
services:
  auditarr:
    image: ghcr.io/richipargo/auditarr:latest
    container_name: auditarr
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
    environment:
      - NODE_ENV=production
      - HOST=0.0.0.0
      - PORT=3000
      # Optional token protecting POST /api/{topic}
      # - AUDITARR_API_TOKEN=change-me
```

---

## Usage

### Publish a Message

```bash
# Basic message
curl -d "Server backup completed" http://localhost:3000/api/backup

# With ntfy.sh headers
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

If `AUDITARR_API_TOKEN` (or `NUXT_API_TOKEN`) is configured, include either `-H "Authorization: Bearer <token>"` or `?auth=<token>` on `POST /api/{topic}`.

### Configure Sonarr/Radarr

1. Go to **Settings -> Connect**
2. Add **ntfy** notification
3. Set URL to: `http://your-auditarr-server:3000/api/sonarr` (or `radarr`)
4. Test and save

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/{topic}` | Publish a message to a topic (normalizes topic to lowercase; returns the persisted message JSON) |
| `GET` | `/api/{topic}` | Get messages for a topic (`limit` 1-500 default `100`, `offset` >= 0) |
| `GET` | `/api/topics` | List all unique topic names |
| `GET` | `/api/messages` | Get filtered, paginated messages and SQL-aggregated stats |

### Supported Headers / Query Parameters / JSON Keys (ntfy.sh compatible)

- `X-Title` / `Title` / `t` / `ti` - Message title
- `X-Priority` / `Priority` / `p` / `prio` - Priority `1`-`5` or named (`min`, `low`, `default`, `high`, `urgent`/`max`)
- `X-Tags` / `Tags` / `tag` / `ta` - Comma-separated tags (or JSON array)
- `X-Click` / `Click` - URL to open when message is clicked
- `X-Icon` / `Icon` - Icon URL
- `X-Actions` / `Actions` / `action` - JSON array of action buttons (`view` and `http`)
- Media metadata headers such as `X-Quality`, `X-Size`, `X-Release-Group`, `X-Indexer`, `X-Download-Client`, `X-Series-Name`, `X-Episode-Title`, `X-Episode-Number`, `X-Season-Number`, `X-Movie-Title`, `X-Movie-Year`, `X-Custom-Format-Score`, `X-File-Name`, `X-Poster`, `X-Fanart`, `X-IMDb-ID`, `X-TMDb-ID`, `X-TVDb-ID`, `X-Trakt-ID`

### `GET /api/messages` Query Parameters & Response

Query params:
- `topic` - Filter by topic name (case-insensitive; `'all'` disables topic filter)
- `search` - Search in message content, topic, or title
- `startDate` - ISO date/datetime string (inclusive; date-only `YYYY-MM-DD` starts at `00:00:00.000Z`)
- `endDate` - ISO date/datetime string (inclusive; date-only `YYYY-MM-DD` ends at `23:59:59.999Z`)
- `limit` - Page size (`1`-`500`, default `50`)
- `offset` - Row offset (`>= 0`, default `0`)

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

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST` | `0.0.0.0` | Server host binding |
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `production` | Node.js environment |
| `AUDITARR_API_TOKEN` | _(unset)_ | Optional token protecting `POST /api/{topic}` (`NUXT_API_TOKEN` also supported) |

### Database & Quality Commands

```bash
# Generate SQLite migrations from server/db/schema.sqlite.ts
npm run db:generate

# Apply SQLite migrations
npm run db:migrate

# Seed with example Sonarr/Radarr notifications
npm run db:seed

# Run lint, typecheck, tests, and build
npm run lint
npm run typecheck
npm test
npm run build
```

---

## Project Structure

```
auditarr/
├── app/
│   ├── components/       # Vue components (MessageTable, MessageModal)
│   ├── composables/      # State management (useMessages, useMessageModal)
│   ├── pages/            # Pages (index, messages)
│   └── utils/            # Typed API wrapper and topic icon/color mappings
├── server/
│   ├── api/              # H3 API endpoints
│   ├── db/               # SQLite schema and NuxtHub migrations
│   ├── schemas/          # Zod v4 validation schemas
│   ├── tasks/            # Nitro seed task
│   └── utils/            # ntfy parsing/auth and DB-to-DTO mappers
├── test/
│   ├── api/              # Integration tests against in-memory libSQL
│   ├── nuxt/             # Component tests
│   └── unit/             # Pure unit tests
├── .github/workflows/
│   ├── ci.yml            # Lint, typecheck, test & build
│   └── docker.yml        # Multi-arch Docker build & publish
├── Dockerfile            # Multi-stage Docker build
├── docker-compose.yml    # Local Docker deployment
└── entrypoint.sh         # Volume permissions & migration runner
```

---

## Tech Stack

- **Framework**: [Nuxt 4](https://nuxt.com) + [NuxtHub Core](https://hub.nuxt.com)
- **UI**: [Nuxt UI v4](https://ui.nuxt.com) + [Tailwind CSS v4](https://tailwindcss.com)
- **Database**: SQLite via [`@libsql/client`](https://github.com/tursodatabase/libsql-client-ts) + [Drizzle ORM](https://orm.drizzle.team)
- **Validation**: [Zod v4](https://zod.dev)
- **Testing**: [Vitest](https://vitest.dev) + `@nuxt/test-utils`
- **Deployment**: Docker + GitHub Container Registry

---

## License

MIT
