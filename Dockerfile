# Build stage — always runs natively on $BUILDPLATFORM to avoid slow/hanging QEMU emulation of Vite/Rolldown
FROM --platform=$BUILDPLATFORM node:26-bookworm AS builder

ARG APP_VERSION=""
ARG APP_COMMIT=""

ENV APP_VERSION=${APP_VERSION}
ENV APP_COMMIT=${APP_COMMIT}
ENV NUXT_TELEMETRY_DISABLED=1

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY . .

# Build the self-contained production output once (shared across target architectures)
RUN npm run build

# Swap only the single native binary (@libsql/linux-<arch>-gnu/index.node) when cross-building
FROM --platform=$BUILDPLATFORM node:26-bookworm AS target-output

ARG BUILDARCH
ARG TARGETARCH

WORKDIR /app

COPY --from=builder /app/.output ./.output

RUN set -eu; \
  if [ "$TARGETARCH" != "$BUILDARCH" ]; then \
    case "$TARGETARCH" in \
      amd64) LIBSQL_PKG="@libsql/linux-x64-gnu" ;; \
      arm64) LIBSQL_PKG="@libsql/linux-arm64-gnu" ;; \
      *) echo "Unsupported TARGETARCH: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    LIBSQL_VER=$(node -p "require('./.output/server/node_modules/libsql/package.json').version"); \
    echo "Swapping native libsql binary to ${LIBSQL_PKG}@${LIBSQL_VER} (${BUILDARCH} -> ${TARGETARCH})..."; \
    rm -rf ./.output/server/node_modules/@libsql/linux-*; \
    mkdir -p "./.output/server/node_modules/${LIBSQL_PKG}" /tmp/libsql-pack; \
    cd /tmp/libsql-pack; \
    npm pack "${LIBSQL_PKG}@${LIBSQL_VER}" --silent | tail -n 1 | xargs -I{} tar -xzf "{}" --strip-components=1 -C "/app/.output/server/node_modules/${LIBSQL_PKG}"; \
    cd /app; \
    rm -rf /tmp/libsql-pack; \
  fi

# Production stage (slim glibc image; no root node_modules needed)
FROM node:26-bookworm-slim AS runner

ARG APP_VERSION=""
ARG APP_COMMIT=""

LABEL org.opencontainers.image.title="AuditArr" \
      org.opencontainers.image.description="Persistent notification audit trail for homelab apps" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_COMMIT}"

# Install gosu for privilege dropping
RUN apt-get update && apt-get install -y --no-install-recommends gosu && rm -rf /var/lib/apt/lists/*

ENV HOST=0.0.0.0
ENV PORT=3000
ENV NODE_ENV=production
ENV NUXT_TELEMETRY_DISABLED=1
ENV APP_VERSION=${APP_VERSION}
ENV APP_COMMIT=${APP_COMMIT}

WORKDIR /app

# Create data directory owned by node before copying build artifacts to avoid chown layer duplication
RUN mkdir -p /app/data/db && chown -R node:node /app

# Copy self-contained server/client output and standalone migration runner
COPY --from=target-output --chown=node:node /app/.output ./.output
COPY --chown=node:node scripts/migrate.mjs ./scripts/migrate.mjs

# Copy entrypoint script
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Entrypoint handles volume permissions, standalone SQLite migrations, and starts the app as non-root
ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", ".output/server/index.mjs"]
