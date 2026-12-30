import { describe, expect, it } from 'vitest';
import {
  RequestValidationError,
  extractJsonMessageText,
  extractMetadataFromRequest,
  normalizeTopic,
  parseDateRangeBound,
  parsePriority,
} from '../../server/utils/ntfy';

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
    expect(() => parsePriority('critical')).toThrow(RequestValidationError);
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
