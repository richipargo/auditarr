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

# Build the self-contained production output
RUN npm run build

# Production stage (slim glibc image; no root node_modules needed)
FROM node:22-bookworm-slim AS runner

# Install gosu for privilege dropping
RUN apt-get update && apt-get install -y --no-install-recommends gosu && rm -rf /var/lib/apt/lists/*

ENV HOST=0.0.0.0
ENV PORT=3000
ENV NODE_ENV=production
ENV NUXT_TELEMETRY_DISABLED=1

WORKDIR /app

# Create data directory owned by node before copying build artifacts to avoid chown layer duplication
RUN mkdir -p /app/data/db && chown -R node:node /app

# Copy self-contained server/client output and standalone migration runner
COPY --from=builder --chown=node:node /app/.output ./.output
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
