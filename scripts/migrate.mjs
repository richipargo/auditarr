import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CREATE_MIGRATIONS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS _hub_migrations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);`;

const APPLIED_MIGRATIONS_SQL = 'SELECT id, name, applied_at FROM _hub_migrations ORDER BY id';

/**
 * Split SQL migration content into individual executable statements.
 * Strips line comments (including Drizzle's `--> statement-breakpoint`) and
 * block comments outside quotes, and ignores semicolons inside quoted strings.
 */
export function splitSqlStatements(sqlContent) {
  const statements = [];
  let current = '';
  let inQuote = '';

  for (let i = 0; i < sqlContent.length; i += 1) {
    const char = sqlContent[i];
    const next = sqlContent[i + 1];

    if (inQuote) {
      current += char;
      if (char === '\\' && next !== undefined) {
        current += next;
        i += 1;
        continue;
      }
      if (char === inQuote) {
        if (next === inQuote) {
          current += next;
          i += 1;
          continue;
        }
        inQuote = '';
      }
      continue;
    }

    if (char === '-' && next === '-') {
      while (i < sqlContent.length && sqlContent[i] !== '\n') {
        i += 1;
      }
      current += '\n';
      continue;
    }

    if (char === '/' && next === '*') {
      i += 2;
      while (i < sqlContent.length && !(sqlContent[i] === '*' && sqlContent[i + 1] === '/')) {
        i += 1;
      }
      i += 1;
      continue;
    }

    if (char === '\'' || char === '"') {
      inQuote = char;
      current += char;
      continue;
    }

    if (char === ';') {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
      continue;
    }

    current += char;
  }

  const trailing = current.trim();
  if (trailing.length > 0) {
    statements.push(trailing);
  }

  return statements;
}

/**
 * Resolve `@libsql/client`'s ESM entrypoint from `.output/server/node_modules/@libsql/client`
 * when running in the slim Docker runner (no root `node_modules`), falling back to standard ESM resolution.
 * Note: Nitro only traces the ESM build into `.output`, so `createRequire` would fail looking for `lib-cjs`.
 */
export async function loadCreateClient() {
  const bundledPkgDir = resolve(process.cwd(), '.output/server/node_modules/@libsql/client');
  const bundledPkgJson = join(bundledPkgDir, 'package.json');
  if (existsSync(bundledPkgJson)) {
    const pkg = JSON.parse(await readFile(bundledPkgJson, 'utf8'));
    const exportEntry = pkg.exports?.['.']?.import;
    const relEntry = typeof exportEntry === 'string'
      ? exportEntry
      : (exportEntry?.node ?? exportEntry?.default ?? './lib-esm/node.js');
    const mod = await import(pathToFileURL(resolve(bundledPkgDir, relEntry)).href);
    return mod.createClient;
  }
  const mod = await import('@libsql/client');
  return mod.createClient;
}

/**
 * Apply pending SQLite migrations using the same `_hub_migrations` table schema
 * and migration naming convention as `@nuxthub/core`.
 */
export async function runMigrations(options = {}) {
  const defaultOutputMigrations = resolve(process.cwd(), '.output/server/db/migrations/sqlite');
  const dbPath = options.dbPath
    || process.env.AUDITARR_DB_PATH
    || resolve(process.cwd(), 'data/db/sqlite.db');
  const migrationsDir = options.migrationsDir
    || process.env.AUDITARR_MIGRATIONS_DIR
    || (existsSync(defaultOutputMigrations)
      ? defaultOutputMigrations
      : resolve(process.cwd(), 'server/db/migrations/sqlite'));

  await mkdir(dirname(dbPath), { recursive: true });

  const ownsClient = !options.client;
  const createClient = ownsClient ? await loadCreateClient() : null;
  const client = options.client ?? createClient({ url: `file:${dbPath}` });

  try {
    await client.execute(CREATE_MIGRATIONS_TABLE_SQL);
    const appliedResult = await client.execute(APPLIED_MIGRATIONS_SQL);
    const appliedNames = new Set(
      appliedResult.rows
        .map(row => row.name ?? row[1])
        .filter(name => typeof name === 'string'),
    );

    const files = (await readdir(migrationsDir))
      .filter(file => file.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    const pending = files
      .map(filename => ({ filename, name: filename.replace(/\.sql$/, '') }))
      .filter(entry => !appliedNames.has(entry.name));

    console.log(`Found ${appliedNames.size} applied migration${appliedNames.size === 1 ? '' : 's'}`);

    if (pending.length === 0) {
      console.log('Database migrations up to date.');
      return { applied: [], skipped: appliedNames.size };
    }

    const applied = [];
    for (const migration of pending) {
      const sqlContent = await readFile(join(migrationsDir, migration.filename), 'utf8');
      const statements = splitSqlStatements(sqlContent);
      const tx = await client.transaction('write');
      try {
        for (const stmt of statements) {
          await tx.execute(stmt);
        }
        await tx.execute({
          sql: 'INSERT INTO _hub_migrations (name) VALUES (?)',
          args: [migration.name],
        });
        await tx.commit();
        console.log(`Applied migration ${migration.filename}`);
        applied.push(migration.name);
      }
      catch (err) {
        await tx.rollback().catch(() => {});
        throw new Error(`Failed to apply migration ${migration.filename}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
      }
    }

    console.log(`Database migrations applied successfully (${applied.length} applied).`);
    return { applied, skipped: appliedNames.size };
  }
  finally {
    if (ownsClient) {
      client.close();
    }
  }
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runMigrations().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
