import { db, schema } from '@nuxthub/db';
import { eq } from 'drizzle-orm';
import { defineEventHandler, getRouterParam, setResponseStatus, type H3Event } from 'h3';
import { publishLiveEvent } from '../../utils/eventBus';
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

    const [deleted] = await db
      .delete(schema.messages)
      .where(eq(schema.messages.id, numericId))
      .returning({ id: schema.messages.id, topic: schema.messages.topic });

    if (!deleted) {
      setResponseStatus(event, 404);
      return { error: 'Message not found' };
    }

    publishLiveEvent({
      type: 'deleted',
      data: { ids: [String(deleted.id)], topic: deleted.topic },
    });

    return { deleted: true, id: String(deleted.id) };
  }
  catch (error) {
    console.error('Error deleting message:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
