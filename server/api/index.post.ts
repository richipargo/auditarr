import {
  defineEventHandler,
  getHeader,
  getHeaders,
  getQuery,
  readRawBody,
  setResponseStatus,
  type H3Event,
} from 'h3';
import { ZodError } from 'zod';
import { consola } from 'consola';
import { messageMetadataSchema } from '../schemas/message';
import { persistMessage } from '../utils/ingest';
import {
  MAX_BODY_BYTES,
  RequestValidationError,
  extractJsonMessageText,
  extractMetadataFromRequest,
  normalizeQueryKeys,
  normalizeTopic,
  sendUnauthorized,
  verifyOptionalApiAuth,
} from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalApiAuth(event)) {
      return sendUnauthorized(event);
    }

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

    const rawText = rawBody ? rawBody.toString('utf8') : '';
    if (!rawText.trim()) {
      throw new RequestValidationError('JSON request body is required');
    }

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

    const jsonBody = parsed as Record<string, unknown>;
    const headers = getHeaders(event);
    const query = getQuery(event);
    const normalizedBody = normalizeQueryKeys(jsonBody);
    const normalizedQuery = normalizeQueryKeys(query);

    const rawTopic = normalizedBody.topic ?? normalizedQuery.topic;
    if (typeof rawTopic !== 'string' || rawTopic.trim().length === 0) {
      throw new RequestValidationError('Topic is required in JSON body');
    }

    const topic = normalizeTopic(rawTopic);
    const message = extractJsonMessageText(jsonBody, query);

    consola.debug(
      '[AuditArr] Root JSON notification received:\n'
      + `  topic: ${topic}\n`
      + `  headers: ${JSON.stringify(headers, null, 2)}\n`
      + `  query: ${JSON.stringify(query, null, 2)}\n`
      + `  body: ${message}`,
    );

    const metadata = extractMetadataFromRequest(headers, query, jsonBody);
    const validatedMetadata = messageMetadataSchema.parse(metadata);

    return await persistMessage(
      {
        topic,
        message,
        metadata: validatedMetadata,
      },
      { event },
    );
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
