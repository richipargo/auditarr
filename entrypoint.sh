#!/bin/sh
set -e

# Ensure NuxtHub data directory exists (/app/data -> /app/data/db/sqlite.db)
mkdir -p /app/data/db

# Fix permissions for volume-mounted data directory
# When using bind mounts, the host directory may have different ownership
if [ -d "/app/data" ]; then
  chown -R node:node /app/data 2>/dev/null || true
  chmod -R 755 /app/data 2>/dev/null || true
fi

# Initialize/upgrade database schema using the standalone _hub_migrations-compatible runner
echo "Checking database migrations..."
gosu node node /app/scripts/migrate.mjs

# Drop privileges to node user and execute the application
exec gosu node "$@"
