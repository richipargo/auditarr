import { describe, expect, it, afterEach } from 'vitest';
import { createEvent } from 'h3';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import {
  RequestValidationError,
  extractJsonMessageText,
  extractMetadataFromRequest,
  isAuthConfigured,
  normalizeTopic,
  parseDateRangeBound,
  parsePriority,
  sendUnauthorized,
  verifyOptionalApiAuth,
  verifyOptionalReadAuth,
} from '../../server/utils/ntfy';
import { messageFiltersSchema } from '../../server/schemas/message';

function makeEvent(url: string, headers: Record<string, string> = {}) {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.url = url;
  req.method = 'POST';
  req.headers = headers;
  const res = new ServerResponse(req);
  return createEvent(req, res);
}

describe('normalizeTopic', () => {
  it('trims and lowercases valid topics', () => {
    expect(normalizeTopic('  Sonarr_TV-1.0  ')).toBe('sonarr_tv-1.0');
  });

  it('rejects empty or invalid topics', () => {
    expect(() => normalizeTopic('')).toThrow(RequestValidationError);
    expect(() => normalizeTopic('bad topic!')).toThrow(RequestValidationError);
    expect(() => normalizeTopic('a/b')).toThrow(RequestValidationError);
    expect(() => normalizeTopic('a'.repeat(101))).toThrow(RequestValidationError);
  });
});

describe('parsePriority', () => {
  it('maps named priorities', () => {
    expect(parsePriority('min')).toBe(1);
    expect(parsePriority('LOW')).toBe(2);
    expect(parsePriority('default')).toBe(3);
    expect(parsePriority('High')).toBe(4);
    expect(parsePriority('urgent')).toBe(5);
    expect(parsePriority('critical')).toBe(5);
    expect(parsePriority('max')).toBe(5);
  });

  it('parses integer strings strictly so out-of-range values reach Zod', () => {
    expect(parsePriority('1')).toBe(1);
    expect(parsePriority('5')).toBe(5);
    expect(parsePriority('0')).toBe(0);
    expect(parsePriority('99')).toBe(99);
    expect(parsePriority(4)).toBe(4);
  });

  it('rejects invalid priorities', () => {
    expect(() => parsePriority('invalid')).toThrow(RequestValidationError);
    expect(() => parsePriority('3.5')).toThrow(RequestValidationError);
    expect(() => parsePriority(2.5)).toThrow(RequestValidationError);
  });
});

describe('extractMetadataFromRequest', () => {
  it('extracts headers and mixed-case query params', () => {
    const result = extractMetadataFromRequest(
      { 'x-filename': 'movie.mkv', 'x-imdb-id': 'tt0111161' },
      { Title: 'From Query', Priority: 'high', Tags: 'tv, new' },
    );

    expect(result.title).toBe('From Query');
    expect(result.priority).toBe(4);
    expect(result.tags).toEqual(['tv', 'new']);
    expect(result.metadata?.fileName).toBe('movie.mkv');
    expect(result.metadata?.filename).toBeUndefined();
    expect(result.metadata?.imdbId).toBe('tt0111161');
    expect(result.metadata?.rawPayload).toBeUndefined();
  });

  it('extracts ntfy JSON body fields including poster and metadata', () => {
    const jsonBody = {
      message: 'Downloaded',
      title: 'Radarr Update',
      priority: 4,
      tags: ['movie', '4k'],
      metadata: {
        poster: 'https://example.com/poster.jpg',
        customFormatScore: 0,
      },
    };

    const result = extractMetadataFromRequest({}, {}, jsonBody);
    expect(extractJsonMessageText(jsonBody, {})).toBe('Downloaded');
    expect(result.title).toBe('Radarr Update');
    expect(result.priority).toBe(4);
    expect(result.tags).toEqual(['movie', '4k']);
    expect(result.metadata?.poster).toBe('https://example.com/poster.jpg');
    expect(result.metadata?.customFormatScore).toBe(0);
    expect(result.metadata?.rawPayload).toEqual(jsonBody);
  });

  it('throws RequestValidationError on malformed or non-array actions JSON', () => {
    expect(() => extractMetadataFromRequest({ 'x-actions': '{bad' }, {})).toThrow(RequestValidationError);
    expect(() => extractMetadataFromRequest({ 'x-actions': '{"action":"view"}' }, {})).toThrow(RequestValidationError);
  });
});

describe('parseDateRangeBound', () => {
  it('expands date-only bounds to full UTC day range', () => {
    expect(parseDateRangeBound('2026-09-12', 'start').toISOString()).toBe('2026-09-12T00:00:00.000Z');
    expect(parseDateRangeBound('2026-09-12', 'end').toISOString()).toBe('2026-09-12T23:59:59.999Z');
  });

  it('parses full ISO timestamps as-is', () => {
    expect(parseDateRangeBound('2026-09-12T14:30:00Z', 'end').toISOString()).toBe('2026-09-12T14:30:00.000Z');
  });

  it('throws on invalid dates', () => {
    expect(() => parseDateRangeBound('not-a-date', 'start')).toThrow(RequestValidationError);
    expect(() => parseDateRangeBound('2026-02-31', 'end')).toThrow(RequestValidationError);
    expect(() => parseDateRangeBound('   ', 'start')).toThrow(RequestValidationError);
  });
});

describe('auth helpers', () => {
  afterEach(() => {
    delete process.env.AUDITARR_API_TOKEN;
    delete process.env.NUXT_API_TOKEN;
    delete process.env.AUDITARR_BASIC_USER;
    delete process.env.AUDITARR_BASIC_PASSWORD;
    delete process.env.AUDITARR_PROTECT_READS;
  });

  it('allows requests when no auth is configured', () => {
    const event = makeEvent('/api/test');
    expect(isAuthConfigured(event)).toBe(false);
    expect(verifyOptionalApiAuth(event)).toBe(true);
    expect(verifyOptionalReadAuth(event)).toBe(true);
  });

  it('supports Basic user:pass and sets WWW-Authenticate header on unauthorized', () => {
    process.env.AUDITARR_BASIC_USER = 'admin';
    process.env.AUDITARR_BASIC_PASSWORD = 'secret';

    const okHeader = `Basic ${Buffer.from('admin:secret').toString('base64')}`;
    const badHeader = `Basic ${Buffer.from('admin:wrong').toString('base64')}`;

    expect(isAuthConfigured(makeEvent('/api/test'))).toBe(true);
    expect(verifyOptionalApiAuth(makeEvent('/api/test', { authorization: okHeader }))).toBe(true);
    expect(verifyOptionalApiAuth(makeEvent('/api/test', { authorization: badHeader }))).toBe(false);

    const unauthEvent = makeEvent('/api/test');
    const body = sendUnauthorized(unauthEvent);
    expect(body).toEqual({ error: 'Unauthorized' });
    expect(unauthEvent.node.res.statusCode).toBe(401);
    expect(unauthEvent.node.res.getHeader('www-authenticate')).toBe('Basic realm="AuditArr"');
  });

  it('supports ntfy token-via-Basic and optional read protection', () => {
    process.env.AUDITARR_API_TOKEN = 'tok-123';
    process.env.AUDITARR_PROTECT_READS = 'true';

    const emptyUserBasic = `Basic ${Buffer.from(':tok-123').toString('base64')}`;
    const tkUserBasic = `Basic ${Buffer.from('tk:tok-123').toString('base64')}`;
    const wrongUserBasic = `Basic ${Buffer.from('bob:tok-123').toString('base64')}`;

    expect(verifyOptionalReadAuth(makeEvent('/api/messages'))).toBe(false);
    expect(verifyOptionalReadAuth(makeEvent('/api/messages', { authorization: emptyUserBasic }))).toBe(true);
    expect(verifyOptionalReadAuth(makeEvent('/api/messages', { authorization: tkUserBasic }))).toBe(true);
    expect(verifyOptionalReadAuth(makeEvent('/api/messages', { authorization: wrongUserBasic }))).toBe(false);
  });

  it('treats empty string priority query params as undefined', () => {
    const parsed = messageFiltersSchema.parse({ priority: '', minPriority: '' });
    expect(parsed.priority).toBeUndefined();
    expect(parsed.minPriority).toBeUndefined();
  });
});
