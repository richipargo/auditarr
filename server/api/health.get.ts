import { db, schema } from '@nuxthub/db';
import { sql } from 'drizzle-orm';
import { defineEventHandler, setResponseStatus, type H3Event } from 'h3';
import { healthResponseSchema } from '../schemas/message';

export default defineEventHandler(async (event: H3Event) => {
  const timestamp = new Date().toISOString();
  const uptimeSeconds = Math.floor(process.uptime());

  try {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.messages);

    return healthResponseSchema.parse({
      status: 'ok',
      database: 'connected',
      messageCount: Number(row?.count ?? 0),
      uptimeSeconds,
      timestamp,
    });
  }
  catch (error) {
    console.error('Health check failed:', error);
    setResponseStatus(event, 503);
    return healthResponseSchema.parse({
      status: 'error',
      database: 'disconnected',
      uptimeSeconds,
      timestamp,
    });
  }
});
