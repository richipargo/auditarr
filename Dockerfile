# Build stage
FROM node:22-bookworm AS builder

ENV NUXT_TELEMETRY_DISABLED=1

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Production stage
FROM node:22-bookworm AS runner

# Install gosu for privilege dropping
RUN apt-get update && apt-get install -y --no-install-recommends gosu && rm -rf /var/lib/apt/lists/*

ENV HOST=0.0.0.0
ENV PORT=3000
ENV NODE_ENV=production
ENV NUXT_TELEMETRY_DISABLED=1

WORKDIR /app

# Create node user and group if they don't exist
RUN if ! id -u node >/dev/null 2>&1; then \
    addgroup -S node && \
    adduser -S -G node node; \
    fi

# Copy config, schema, and migrations before npm ci so postinstall (`nuxt prepare`)
# has the real configuration and schema available
COPY --from=builder /app/nuxt.config.ts ./nuxt.config.ts
COPY --from=builder /app/app/app.config.ts ./app/app.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/server/db/schema.sqlite.ts ./server/db/schema.sqlite.ts
COPY --from=builder /app/server/db/migrations ./server/db/migrations

# Copy package files and install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev

# Copy built application from builder
COPY --from=builder /app/.output ./.output

# Create data directory for SQLite database (hub.dir: 'data' -> /app/data/db/sqlite.db)
RUN mkdir -p /app/data/db && chown -R node:node /app

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Copy entrypoint script
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Entrypoint handles permissions, database migrations, and starts the app as non-root
ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", ".output/server/index.mjs"]
