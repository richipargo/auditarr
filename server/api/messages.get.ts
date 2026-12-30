import { db, schema } from '@nuxthub/db';
import { desc, gte, sql } from 'drizzle-orm';
import { defineEventHandler, getQuery, setResponseStatus, type H3Event } from 'h3';
import { messageFiltersSchema, messagesPageSchema } from '../schemas/message';
import { toMessageResponseList } from '../utils/messages';
import { buildMessageFilterConditions, combineFilterConditions } from '../utils/filters';
import { RequestValidationError, sendUnauthorized, verifyOptionalReadAuth } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalReadAuth(event)) {
      return sendUnauthorized(event);
    }

    const parsedQuery = messageFiltersSchema.safeParse(getQuery(event));
    if (!parsedQuery.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid query parameters', details: parsedQuery.error.issues };
    }

    const filters = parsedQuery.data;
    const conditions = buildMessageFilterConditions(filters);
    const whereClause = combineFilterConditions(conditions);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const rowsQuery = db
      .select()
      .from(schema.messages)
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(filters.limit)
      .offset(filters.offset);

    const statsQuery = db
      .select({
        total: sql<number>`count(*)`,
        highPriorityCount: sql<number>`coalesce(sum(case when ${schema.messages.priority} >= 4 then 1 else 0 end), 0)`,
        recentCount: sql<number>`coalesce(sum(case when ${gte(schema.messages.createdAt, oneDayAgo)} then 1 else 0 end), 0)`,
      })
      .from(schema.messages);

    const [rows, statsRows] = await Promise.all([
      whereClause ? rowsQuery.where(whereClause) : rowsQuery,
      whereClause ? statsQuery.where(whereClause) : statsQuery,
    ]);

    const stats = statsRows[0] ?? { total: 0, highPriorityCount: 0, recentCount: 0 };

    return messagesPageSchema.parse({
      messages: toMessageResponseList(rows),
      total: Number(stats.total),
      limit: filters.limit,
      offset: filters.offset,
      highPriorityCount: Number(stats.highPriorityCount),
      recentCount: Number(stats.recentCount),
    });
  }
  catch (error) {
    if (error instanceof RequestValidationError) {
      setResponseStatus(event, 400);
      return { error: error.message };
    }
    console.error('Error retrieving messages:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
