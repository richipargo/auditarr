import {
  defineEventHandler,
  getHeader,
  getRouterParam,
  readRawBody,
  setResponseStatus,
  type H3Event,
} from 'h3';
import { ZodError } from 'zod';
import { messageMetadataSchema } from '../../schemas/message';
import { parseArrWebhook } from '../../utils/arrWebhooks';
import { persistMessage } from '../../utils/ingest';
import {
  MAX_BODY_BYTES,
  RequestValidationError,
  sendUnauthorized,
  verifyOptionalApiAuth,
} from '../../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalApiAuth(event)) {
      return sendUnauthorized(event);
    }

    const rawSource = getRouterParam(event, 'source');
    if (!rawSource) {
      setResponseStatus(event, 400);
      return { error: 'Webhook source is required' };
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
      throw new RequestValidationError('Webhook JSON body is required');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    }
    catch {
      throw new RequestValidationError('Invalid JSON webhook payload');
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new RequestValidationError('Webhook payload must be a JSON object');
    }

    const webhook = parseArrWebhook(rawSource, parsed as Record<string, unknown>);
    const validatedMetadata = messageMetadataSchema.parse(webhook.metadata);

    return await persistMessage(
      {
        topic: webhook.topic,
        message: webhook.message,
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
    console.error('Error processing webhook:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
