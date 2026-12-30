import { sql } from 'drizzle-orm';
import { db } from '@nuxthub/db';
import { consola } from 'consola';

export default defineNitroPlugin(async () => {
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  try {
    await db.run(sql`PRAGMA journal_mode = WAL`);
    await db.run(sql`PRAGMA busy_timeout = 5000`);
  }
  catch (error) {
    consola.warn('[AuditArr] Could not configure SQLite WAL mode:', error);
  }
});
