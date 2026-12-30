import { db, schema } from '@nuxthub/db';
import { and, eq, inArray, lt, type SQL } from 'drizzle-orm';
import { defineEventHandler, getQuery, readRawBody, setResponseStatus, type H3Event } from 'h3';
import { deleteMessagesBodySchema, deleteMessagesQuerySchema } from '../schemas/message';
import { publishLiveEvent } from '../utils/eventBus';
import { RequestValidationError, normalizeTopic, sendUnauthorized, verifyOptionalApiAuth } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalApiAuth(event)) {
      return sendUnauthorized(event);
    }

    const parsedQuery = deleteMessagesQuerySchema.safeParse(getQuery(event));
    if (!parsedQuery.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid query parameters', details: parsedQuery.error.issues };
    }

    const { topic, olderThanDays, all } = parsedQuery.data;

    let ids: number[] | undefined;
    const rawBody = await readRawBody(event, false);
    const rawText = rawBody ? rawBody.toString('utf8').trim() : '';
    if (rawText.length > 0) {
      let json: unknown;
      try {
        json = JSON.parse(rawText);
      }
      catch {
        setResponseStatus(event, 400);
        return { error: 'Invalid JSON request body' };
      }
      const parsedBody = deleteMessagesBodySchema.safeParse(json);
      if (!parsedBody.success) {
        setResponseStatus(event, 400);
        return { error: 'Invalid request body', details: parsedBody.error.issues };
      }
      ids = parsedBody.data.ids;
    }

    const conditions: SQL[] = [];
    let normalizedTopic: string | undefined;

    if (topic) {
      normalizedTopic = normalizeTopic(topic);
      conditions.push(eq(schema.messages.topic, normalizedTopic));
    }

    if (olderThanDays !== undefined) {
      const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
      conditions.push(lt(schema.messages.createdAt, cutoff));
    }

    if (ids && ids.length > 0) {
      conditions.push(inArray(schema.messages.id, ids));
    }

    if (conditions.length === 0 && !all) {
      setResponseStatus(event, 400);
      return { error: 'Specify topic, olderThanDays, ids, or all=true to delete messages' };
    }

    const deleteQuery = db.delete(schema.messages);
    const deleted = conditions.length > 0
      ? await deleteQuery.where(and(...conditions)).returning({ id: schema.messages.id })
      : await deleteQuery.returning({ id: schema.messages.id });

    if (deleted.length > 0) {
      publishLiveEvent({
        type: 'deleted',
        data: {
          ids: deleted.map(row => String(row.id)),
          topic: normalizedTopic,
        },
      });
    }

    return { deletedCount: deleted.length };
  }
  catch (error) {
    if (error instanceof RequestValidationError) {
      setResponseStatus(event, 400);
      return { error: error.message };
    }
    console.error('Error deleting messages:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
