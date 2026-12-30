import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createClient } from '@libsql/client';
import { afterEach, describe, expect, it } from 'vitest';
import { runMigrations, splitSqlStatements } from '../../scripts/migrate.mjs';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'auditarr-migrate-'));
  tempDirs.push(dir);
  return dir;
}

describe('scripts/migrate.mjs', () => {
  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('splits SQL statements while stripping comments and preserving quoted semicolons', () => {
    const sql = `
      -- Leading comment
      CREATE TABLE foo (id INTEGER PRIMARY KEY, label TEXT DEFAULT 'a;b');--> statement-breakpoint
      /* Block comment
         with ; semicolon */
      CREATE INDEX foo_label_idx ON foo (label);
      INSERT INTO foo (label) VALUES ('it''s;fine');
    `;

    expect(splitSqlStatements(sql)).toEqual([
      `CREATE TABLE foo (id INTEGER PRIMARY KEY, label TEXT DEFAULT 'a;b')`,
      'CREATE INDEX foo_label_idx ON foo (label)',
      `INSERT INTO foo (label) VALUES ('it''s;fine')`,
    ]);
  });

  it('applies SQLite migrations into _hub_migrations and is idempotent on re-run', async () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'db', 'sqlite.db');
    const migrationsDir = resolve(process.cwd(), 'server/db/migrations/sqlite');

    const first = await runMigrations({ dbPath, migrationsDir });
    expect(first).toEqual({
      applied: ['0000_green_aaron_stack', '0002_curly_bloodstorm', '0002_overconfident_meltdown'],
      skipped: 0,
    });

    const client = createClient({ url: `file:${dbPath}` });
    try {
      const appliedRows = await client.execute('SELECT name FROM _hub_migrations ORDER BY id');
      expect(appliedRows.rows.map(r => r.name)).toEqual([
        '0000_green_aaron_stack',
        '0002_curly_bloodstorm',
        '0002_overconfident_meltdown',
      ]);

      const tables = await client.execute(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'messages'`,
      );
      expect(tables.rows).toHaveLength(1);

      const columns = await client.execute('PRAGMA table_info(messages)');
      expect(columns.rows.map(r => r.name)).toContain('acknowledgedAt');

      const indexes = await client.execute(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'messages_%' ORDER BY name`,
      );
      expect(indexes.rows.map(r => r.name)).toEqual([
        'messages_acknowledged_at_idx',
        'messages_created_at_idx',
        'messages_priority_idx',
        'messages_topic_idx',
      ]);
    }
    finally {
      client.close();
    }

    const second = await runMigrations({ dbPath, migrationsDir });
    expect(second).toEqual({ applied: [], skipped: 3 });
  });
});
