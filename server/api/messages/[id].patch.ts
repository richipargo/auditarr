import { db, schema } from '@nuxthub/db';
import { eq } from 'drizzle-orm';
import { defineEventHandler, getRouterParam, readRawBody, setResponseStatus, type H3Event } from 'h3';
import { acknowledgeMessageBodySchema, messageResponseSchema } from '../../schemas/message';
import { publishLiveEvent } from '../../utils/eventBus';
import { toMessageResponse } from '../../utils/messages';
import { sendUnauthorized, verifyOptionalApiAuth } from '../../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalApiAuth(event)) {
      return sendUnauthorized(event);
    }

    const rawId = getRouterParam(event, 'id');
    if (!rawId || !/^\d+$/.test(rawId)) {
      setResponseStatus(event, 400);
      return { error: 'Invalid message id' };
    }

    const numericId = Number(rawId);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
      setResponseStatus(event, 400);
      return { error: 'Invalid message id' };
    }

    let acknowledged = true;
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
      const parsedBody = acknowledgeMessageBodySchema.safeParse(json);
      if (!parsedBody.success) {
        setResponseStatus(event, 400);
        return { error: 'Invalid request body', details: parsedBody.error.issues };
      }
      acknowledged = parsedBody.data.acknowledged;
    }

    const [existing] = await db
      .select({ id: schema.messages.id, priority: schema.messages.priority })
      .from(schema.messages)
      .where(eq(schema.messages.id, numericId))
      .limit(1);

    if (!existing) {
      setResponseStatus(event, 404);
      return { error: 'Message not found' };
    }

    if (acknowledged && existing.priority < 4) {
      setResponseStatus(event, 400);
      return { error: 'Only high and urgent (priority 4-5) notifications can be acknowledged' };
    }

    const [updated] = await db
      .update(schema.messages)
      .set({ acknowledgedAt: acknowledged ? new Date() : null })
      .where(eq(schema.messages.id, numericId))
      .returning();

    if (!updated) {
      setResponseStatus(event, 404);
      return { error: 'Message not found' };
    }

    publishLiveEvent({
      type: 'updated',
      data: {
        ids: [String(updated.id)],
        topic: updated.topic,
        acknowledged,
      },
    });

    return messageResponseSchema.parse(toMessageResponse(updated));
  }
  catch (error) {
    console.error('Error updating message:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
