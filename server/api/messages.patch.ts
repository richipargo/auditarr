import { db, schema } from '@nuxthub/db';
import { and, eq, gte, inArray, isNotNull, isNull, type SQL } from 'drizzle-orm';
import { defineEventHandler, readRawBody, setResponseStatus, type H3Event } from 'h3';
import { bulkAcknowledgeMessagesBodySchema } from '../schemas/message';
import { publishLiveEvent } from '../utils/eventBus';
import { RequestValidationError, normalizeTopic, sendUnauthorized, verifyOptionalApiAuth } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalApiAuth(event)) {
      return sendUnauthorized(event);
    }

    const rawBody = await readRawBody(event, false);
    const rawText = rawBody ? rawBody.toString('utf8').trim() : '';
    if (rawText.length === 0) {
      setResponseStatus(event, 400);
      return { error: 'Request body is required' };
    }

    let json: unknown;
    try {
      json = JSON.parse(rawText);
    }
    catch {
      setResponseStatus(event, 400);
      return { error: 'Invalid JSON request body' };
    }

    const parsedBody = bulkAcknowledgeMessagesBodySchema.safeParse(json);
    if (!parsedBody.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid request body', details: parsedBody.error.issues };
    }

    const { acknowledged, ids, topic, minPriority, all } = parsedBody.data;
    const conditions: SQL[] = [];
    let normalizedTopic: string | undefined;

    if (ids && ids.length > 0) {
      conditions.push(inArray(schema.messages.id, ids));
    }

    if (topic) {
      normalizedTopic = normalizeTopic(topic);
      conditions.push(eq(schema.messages.topic, normalizedTopic));
    }

    if (minPriority !== undefined) {
      conditions.push(gte(schema.messages.priority, minPriority));
    }

    if (conditions.length === 0 && !all) {
      setResponseStatus(event, 400);
      return { error: 'Specify ids, topic, minPriority, or all=true to update messages' };
    }

    if (acknowledged) {
      conditions.push(gte(schema.messages.priority, minPriority !== undefined ? Math.max(4, minPriority) : 4));
    }

    conditions.push(
      acknowledged ? isNull(schema.messages.acknowledgedAt) : isNotNull(schema.messages.acknowledgedAt),
    );

    const updated = await db
      .update(schema.messages)
      .set({ acknowledgedAt: acknowledged ? new Date() : null })
      .where(and(...conditions))
      .returning({ id: schema.messages.id });

    if (updated.length > 0) {
      publishLiveEvent({
        type: 'updated',
        data: {
          ids: updated.map(row => String(row.id)),
          topic: normalizedTopic,
          acknowledged,
        },
      });
    }

    return { updatedCount: updated.length };
  }
  catch (error) {
    if (error instanceof RequestValidationError) {
      setResponseStatus(event, 400);
      return { error: error.message };
    }
    console.error('Error bulk updating messages:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
