import { db, schema } from '@nuxthub/db';
import { isNotNull } from 'drizzle-orm';
import { defineEventHandler, setResponseStatus, type H3Event } from 'h3';
import { tagsArraySchema } from '../schemas/message';
import { sendUnauthorized, verifyOptionalReadAuth } from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalReadAuth(event)) {
      return sendUnauthorized(event);
    }

    const rows = await db
      .select({ tags: schema.messages.tags })
      .from(schema.messages)
      .where(isNotNull(schema.messages.tags));

    const uniqueTags = new Set<string>();
    for (const row of rows) {
      if (!row.tags) continue;
      try {
        const parsed = JSON.parse(row.tags);
        if (Array.isArray(parsed)) {
          for (const tag of parsed) {
            if (typeof tag === 'string' && tag.trim().length > 0) {
              uniqueTags.add(tag.trim());
            }
          }
        }
      }
      catch {
        // Skip rows with malformed tags JSON
      }
    }

    const sorted = Array.from(uniqueTags).sort((a, b) => a.localeCompare(b));
    return tagsArraySchema.parse(sorted);
  }
  catch (error) {
    console.error('Error retrieving tags:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
