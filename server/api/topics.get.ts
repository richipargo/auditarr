import { db, schema } from '@nuxthub/db';
import { defineEventHandler, setResponseStatus, type H3Event } from 'h3';
import { topicsArraySchema } from '../schemas/message';
import { sendUnauthorized, verifyOptionalReadAuth } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalReadAuth(event)) {
      return sendUnauthorized(event);
    }

    const results = await db
      .selectDistinct({ topic: schema.messages.topic })
      .from(schema.messages)
      .orderBy(schema.messages.topic);

    const topics = results.map(row => row.topic);

    return topicsArraySchema.parse(topics);
  }
  catch (error) {
    console.error('Error retrieving topics:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
