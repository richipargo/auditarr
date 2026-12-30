import { db, schema } from '@nuxthub/db';
import { and, desc, eq, gte, like, lte, or, sql } from 'drizzle-orm';
import { defineEventHandler, getQuery, setResponseStatus, type H3Event } from 'h3';
import { messageFiltersSchema, messagesPageSchema } from '../schemas/message';
import { toMessageResponseList } from '../utils/messages';
import { RequestValidationError, parseDateRangeBound } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    const parsedQuery = messageFiltersSchema.safeParse(getQuery(event));
    if (!parsedQuery.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid query parameters', details: parsedQuery.error.issues };
    }

    const filters = parsedQuery.data;
    const conditions = [];

    if (filters.topic) {
      const normalizedTopic = filters.topic.trim().toLowerCase();
      if (normalizedTopic && normalizedTopic !== 'all') {
        conditions.push(eq(schema.messages.topic, normalizedTopic));
      }
    }

    if (filters.search) {
      const trimmedSearch = filters.search.trim();
      if (trimmedSearch) {
        const searchPattern = `%${trimmedSearch}%`;
        conditions.push(
          or(
            like(schema.messages.message, searchPattern),
            like(schema.messages.topic, `%${trimmedSearch.toLowerCase()}%`),
            like(schema.messages.title, searchPattern),
          ),
        );
      }
    }

    if (filters.startDate) {
      conditions.push(gte(schema.messages.createdAt, parseDateRangeBound(filters.startDate, 'start')));
    }

    if (filters.endDate) {
      conditions.push(lte(schema.messages.createdAt, parseDateRangeBound(filters.endDate, 'end')));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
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
