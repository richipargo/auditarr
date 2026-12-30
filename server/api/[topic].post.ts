import { db, schema } from '@nuxthub/db';
import {
  defineEventHandler,
  getHeader,
  getHeaders,
  getQuery,
  getRouterParam,
  readRawBody,
  setResponseStatus,
  type H3Event,
} from 'h3';
import { ZodError } from 'zod';
import { consola } from 'consola';
import { messageMetadataSchema, messageResponseSchema } from '../schemas/message';
import { toMessageResponse } from '../utils/messages';
import {
  MAX_BODY_BYTES,
  RequestValidationError,
  extractJsonMessageText,
  extractMetadataFromRequest,
  normalizeQueryKeys,
  normalizeTopic,
  verifyOptionalApiAuth,
} from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalApiAuth(event)) {
      setResponseStatus(event, 401);
      return { error: 'Unauthorized' };
    }

    const rawTopic = getRouterParam(event, 'topic');
    if (!rawTopic) {
      setResponseStatus(event, 400);
      return { error: 'Topic is required' };
    }

    const topic = normalizeTopic(rawTopic);

    const contentLengthHeader = getHeader(event, 'content-length');
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        setResponseStatus(event, 413);
        return { error: 'Payload too large (max 1 MB)' };
      }
    }

    const rawBody = await readRawBody(event, false);
    if (rawBody && rawBody.byteLength > MAX_BODY_BYTES) {
      setResponseStatus(event, 413);
      return { error: 'Payload too large (max 1 MB)' };
    }

    const headers = getHeaders(event);
    const query = getQuery(event);
    const normalizedQuery = normalizeQueryKeys(query);
    const contentType = (getHeader(event, 'content-type') || '').toLowerCase();
    const rawText = rawBody ? rawBody.toString('utf8') : '';

    let jsonBody: Record<string, unknown> | undefined;
    let message = '';

    if (contentType.includes('application/json') && rawText.trim().length > 0) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      }
      catch {
        throw new RequestValidationError('Invalid JSON request body');
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new RequestValidationError('JSON request body must be an object');
      }
      jsonBody = parsed as Record<string, unknown>;
      message = extractJsonMessageText(jsonBody, query);
    }
    else {
      message = rawText || (normalizedQuery.message !== undefined ? String(normalizedQuery.message) : '');
    }

    consola.debug(
      '[AuditArr] Notification received:\n'
      + `  topic: ${topic}\n`
      + `  headers: ${JSON.stringify(headers, null, 2)}\n`
      + `  query: ${JSON.stringify(query, null, 2)}\n`
      + `  body: ${message}`,
    );

    const metadata = extractMetadataFromRequest(headers, query, jsonBody);

    consola.debug(
      '[AuditArr] Extracted metadata:\n'
      + `  topic: ${topic}\n`
      + `  metadata: ${JSON.stringify(metadata, null, 2)}`,
    );

    const validatedMetadata = messageMetadataSchema.parse(metadata);

    const [inserted] = await db.insert(schema.messages).values({
      topic,
      message,
      title: validatedMetadata.title,
      priority: validatedMetadata.priority,
      tags: validatedMetadata.tags ? JSON.stringify(validatedMetadata.tags) : null,
      click: validatedMetadata.click,
      icon: validatedMetadata.icon,
      actions: validatedMetadata.actions ? JSON.stringify(validatedMetadata.actions) : null,
      metadata: validatedMetadata.metadata ? JSON.stringify(validatedMetadata.metadata) : null,
      event: 'message',
      createdAt: new Date(),
    }).returning();

    if (!inserted) {
      setResponseStatus(event, 500);
      return { error: 'Failed to retrieve inserted message' };
    }

    return messageResponseSchema.parse(toMessageResponse(inserted));
  }
  catch (error) {
    if (error instanceof RequestValidationError) {
      setResponseStatus(event, 400);
      return { error: error.message };
    }
    if (error instanceof ZodError) {
      setResponseStatus(event, 400);
      return { error: 'Validation failed', details: error.issues };
    }
    console.error('Error saving message to database:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
