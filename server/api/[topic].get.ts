import { db, schema } from '@nuxthub/db';
import { desc, eq } from 'drizzle-orm';
import { defineEventHandler, getQuery, getRouterParam, setResponseStatus, type H3Event } from 'h3';
import { messagesArraySchema, topicMessagesQuerySchema } from '../schemas/message';
import { toMessageResponseList } from '../utils/messages';
import { RequestValidationError, normalizeTopic, sendUnauthorized, verifyOptionalReadAuth } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalReadAuth(event)) {
      return sendUnauthorized(event);
    }

    const rawTopic = getRouterParam(event, 'topic');
    if (!rawTopic) {
      setResponseStatus(event, 400);
      return { error: 'Topic is required' };
    }

    const topic = normalizeTopic(rawTopic);
    const parsedQuery = topicMessagesQuerySchema.safeParse(getQuery(event));
    if (!parsedQuery.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid query parameters', details: parsedQuery.error.issues };
    }

    const { limit, offset } = parsedQuery.data;

    const rows = await db.select()
      .from(schema.messages)
      .where(eq(schema.messages.topic, topic))
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(limit)
      .offset(offset);

    return messagesArraySchema.parse(toMessageResponseList(rows));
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
