import { timingSafeEqual } from 'node:crypto';
import type { H3Event } from 'h3';
import { getHeader, getQuery, setHeader, setResponseStatus } from 'h3';
import type { MessageMetadata, RichMetadata } from '../schemas/message';

export const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
export const MAX_RAW_PAYLOAD_BYTES = 128 * 1024; // 128 KB
const MAX_RAW_PAYLOAD_PREVIEW_CHARS = 65536;
const TOPIC_PATTERN = /^[a-z0-9._-]{1,100}$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const PRIORITY_MAP: Record<string, number> = {
  min: 1,
  low: 2,
  default: 3,
  high: 4,
  urgent: 5,
  critical: 5,
  max: 5,
};

export class RequestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RequestValidationError';
  }
}

export function normalizeTopic(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !TOPIC_PATTERN.test(normalized)) {
    throw new RequestValidationError(
      'Invalid topic. Must be 1-100 characters matching [a-z0-9._-].',
    );
  }
  return normalized;
}

export function parsePriority(raw: string | number): number {
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw)) {
      throw new RequestValidationError(`Invalid priority: ${raw}`);
    }
    return raw;
  }

  const trimmed = raw.trim();
  const named = PRIORITY_MAP[trimmed.toLowerCase()];
  if (named !== undefined) {
    return named;
  }

  if (/^-?\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  throw new RequestValidationError(`Invalid priority: ${raw}`);
}

export function normalizeQueryKeys(query: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(query)) {
    normalized[key.toLowerCase()] = value;
  }
  return normalized;
}

function asString(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return Array.isArray(value) ? (value[0] !== undefined ? String(value[0]) : undefined) : String(value);
}

function extractRecordString(obj: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const val = asString(obj[key]);
    if (val !== undefined) return val;
  }
  return undefined;
}

export function normalizeRawPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const serialized = JSON.stringify(payload);
  const byteLength = Buffer.byteLength(serialized, 'utf8');
  if (byteLength <= MAX_RAW_PAYLOAD_BYTES) {
    return payload;
  }
  return {
    _truncated: true,
    _originalBytes: byteLength,
    preview: serialized.slice(0, MAX_RAW_PAYLOAD_PREVIEW_CHARS),
  };
}

export function extractMetadataFromRequest(
  headers: Record<string, string | undefined>,
  query: Record<string, unknown>,
  jsonBody?: Record<string, unknown>,
): MessageMetadata {
  const normalizedHeaders = normalizeQueryKeys(headers);
  const normalizedQuery = normalizeQueryKeys(query);
  const normalizedBody = jsonBody ? normalizeQueryKeys(jsonBody) : undefined;

  const get = (names: string[]): string | undefined => {
    for (const name of names) {
      const lower = name.toLowerCase();
      const headerVal = asString(normalizedHeaders[lower]);
      if (headerVal !== undefined) return headerVal;
      const queryVal = asString(normalizedQuery[lower]);
      if (queryVal !== undefined) return queryVal;
      if (normalizedBody) {
        const bodyVal = asString(normalizedBody[lower]);
        if (bodyVal !== undefined) return bodyVal;
      }
    }
    return undefined;
  };

  const metadata: MessageMetadata = {};
  const richMetadata: RichMetadata = {};

  if (normalizedBody && typeof normalizedBody.metadata === 'object' && normalizedBody.metadata !== null && !Array.isArray(normalizedBody.metadata)) {
    const rawMeta = normalizedBody.metadata as Record<string, unknown>;
    const copyString = (key: keyof RichMetadata) => {
      const val = asString(rawMeta[key]);
      if (val !== undefined) {
        (richMetadata as Record<string, unknown>)[key] = val;
      }
    };
    const stringKeys: (keyof RichMetadata)[] = [
      'quality', 'size', 'releaseGroup', 'indexer', 'downloadClient', 'source',
      'customFormat', 'seriesName', 'episodeTitle', 'episodeNumber', 'seasonNumber',
      'movieTitle', 'movieYear', 'poster', 'fanart', 'banner', 'thumbnail', 'image',
      'posterUrl', 'fanartUrl', 'imdbId', 'imdb', 'tmdbId', 'tmdb', 'tvdbId', 'tvdb',
      'traktId', 'trakt', 'fileName', 'filePath', 'grabTrigger', 'host',
      'downloadClientType', 'downloadId', 'publishDate', 'wikiUrl', 'healthType',
      'previousVersion', 'newVersion', 'eventName', 'level', 'status', 'volume',
      'repository', 'schedule', 'snapshotId', 'jobId', 'backupPhase', 'duration',
      'filesProcessed', 'databaseName', 'agent', 'actor', 'target', 'bookTitle',
      'author', 'format', 'contentType', 'attach', 'filename', 'line', 'timestamp',
    ];
    for (const key of stringKeys) {
      copyString(key);
    }
    const arrayKeys: ('categories' | 'genres' | 'indexerFlags')[] = ['categories', 'genres', 'indexerFlags'];
    for (const key of arrayKeys) {
      const val = rawMeta[key];
      if (Array.isArray(val)) {
        const items = val.map(v => asString(v)).filter((v): v is string => v !== undefined);
        if (items.length > 0) {
          richMetadata[key] = items;
        }
      }
    }
    if (rawMeta.customFormatScore !== undefined && rawMeta.customFormatScore !== null && rawMeta.customFormatScore !== '') {
      const score = Number(rawMeta.customFormatScore);
      if (!Number.isFinite(score)) {
        throw new RequestValidationError('Invalid customFormatScore');
      }
      richMetadata.customFormatScore = score;
    }
  }

  const title = get(['x-title', 'title', 't', 'ti']);
  if (title !== undefined) metadata.title = title;

  const rawPriority = normalizedBody?.priority;
  if (typeof rawPriority === 'number') {
    metadata.priority = parsePriority(rawPriority);
  }
  else {
    const priorityStr = get(['x-priority', 'priority', 'p', 'prio']);
    if (priorityStr !== undefined) {
      metadata.priority = parsePriority(priorityStr);
    }
  }

  if (Array.isArray(normalizedBody?.tags)) {
    metadata.tags = normalizedBody.tags
      .map(t => String(t).trim())
      .filter(t => t.length > 0);
  }
  else {
    const tagsStr = get(['x-tags', 'tags', 'tag', 'ta']);
    if (tagsStr !== undefined) {
      metadata.tags = tagsStr.split(',').map(t => t.trim()).filter(t => t.length > 0);
    }
  }

  const click = get(['x-click', 'click']);
  if (click !== undefined) metadata.click = click;

  const icon = get(['x-icon', 'icon']);
  if (icon !== undefined) metadata.icon = icon;

  if (Array.isArray(normalizedBody?.actions)) {
    metadata.actions = normalizedBody.actions as MessageMetadata['actions'];
  }
  else {
    const actionsStr = get(['x-actions', 'actions', 'action']);
    if (actionsStr !== undefined) {
      try {
        const parsed = JSON.parse(actionsStr);
        if (!Array.isArray(parsed)) {
          throw new RequestValidationError('Actions must be a JSON array');
        }
        metadata.actions = parsed;
      }
      catch (err) {
        if (err instanceof RequestValidationError) throw err;
        throw new RequestValidationError('Invalid actions JSON');
      }
    }
  }

  const setRich = (key: keyof RichMetadata, names: string[]) => {
    const val = get(names);
    if (val !== undefined) {
      (richMetadata as Record<string, unknown>)[key] = val;
    }
  };

  setRich('attach', ['x-attach', 'attach']);
  setRich('line', ['x-line', 'line']);
  setRich('timestamp', ['x-timestamp', 'timestamp']);

  setRich('quality', ['x-quality', 'quality']);
  setRich('size', ['x-size', 'size']);
  setRich('releaseGroup', ['x-releasegroup', 'x-release-group', 'releasegroup', 'release-group']);
  setRich('indexer', ['x-indexer', 'indexer']);
  setRich('downloadClient', ['x-downloadclient', 'x-download-client', 'downloadclient', 'download-client']);
  setRich('source', ['x-source', 'source']);
  setRich('customFormat', ['x-customformat', 'x-custom-format', 'customformat', 'custom-format']);

  const customFormatScore = get(['x-customformatscore', 'x-custom-format-score', 'customformatscore', 'custom-format-score']);
  if (customFormatScore !== undefined) {
    const score = Number(customFormatScore);
    if (!Number.isFinite(score)) {
      throw new RequestValidationError(`Invalid customFormatScore: ${customFormatScore}`);
    }
    richMetadata.customFormatScore = score;
  }

  setRich('seriesName', ['x-seriesname', 'x-series-name', 'seriesname', 'series-name']);
  setRich('episodeTitle', ['x-episodetitle', 'x-episode-title', 'episodetitle', 'episode-title']);
  setRich('episodeNumber', ['x-episodenumber', 'x-episode-number', 'episodenumber', 'episode-number']);
  setRich('seasonNumber', ['x-seasonnumber', 'x-season-number', 'seasonnumber', 'season-number']);
  setRich('movieTitle', ['x-movietitle', 'x-movie-title', 'movietitle', 'movie-title']);
  setRich('movieYear', ['x-movieyear', 'x-movie-year', 'movieyear', 'movie-year']);

  // Map x-filename / filename to fileName only to avoid duplicating it under both keys
  setRich('fileName', ['x-filename', 'filename']);
  setRich('filePath', ['x-filepath', 'x-file-path', 'filepath', 'file-path']);

  setRich('poster', ['x-poster', 'poster']);
  setRich('fanart', ['x-fanart', 'fanart']);
  setRich('banner', ['x-banner', 'banner']);
  setRich('thumbnail', ['x-thumbnail', 'thumbnail']);
  setRich('image', ['x-image', 'image']);
  setRich('posterUrl', ['x-posterurl', 'x-poster-url', 'posterurl', 'poster-url']);
  setRich('fanartUrl', ['x-fanarturl', 'x-fanart-url', 'fanarturl', 'fanart-url']);

  setRich('imdbId', ['x-imdbid', 'x-imdb-id', 'imdbid', 'imdb-id']);
  setRich('imdb', ['x-imdb', 'imdb']);
  setRich('tmdbId', ['x-tmdbid', 'x-tmdb-id', 'tmdbid', 'tmdb-id']);
  setRich('tmdb', ['x-tmdb', 'tmdb']);
  setRich('tvdbId', ['x-tvdbid', 'x-tvdb-id', 'tvdbid', 'tvdb-id']);
  setRich('tvdb', ['x-tvdb', 'tvdb']);
  setRich('traktId', ['x-traktid', 'x-trakt-id', 'traktid', 'trakt-id']);
  setRich('trakt', ['x-trakt', 'trakt']);

  if (jsonBody) {
    richMetadata.rawPayload = normalizeRawPayload(jsonBody);
  }

  if (Object.keys(richMetadata).length > 0) {
    metadata.metadata = richMetadata;
  }

  return metadata;
}

export function extractJsonMessageText(jsonBody: Record<string, unknown>, query: Record<string, unknown>): string {
  const normalizedBody = normalizeQueryKeys(jsonBody);
  const normalizedQuery = normalizeQueryKeys(query);
  return extractRecordString(normalizedBody, ['message'])
    ?? extractRecordString(normalizedQuery, ['message'])
    ?? '';
}

export function parseDateRangeBound(value: string, bound: 'start' | 'end'): Date {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new RequestValidationError(`Invalid ${bound}Date: empty string`);
  }

  if (DATE_ONLY_PATTERN.test(trimmed)) {
    const suffix = bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
    const parsed = new Date(`${trimmed}${suffix}`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
      throw new RequestValidationError(`Invalid ${bound}Date: ${value}`);
    }
    return parsed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new RequestValidationError(`Invalid ${bound}Date: ${value}`);
  }
  return parsed;
}

interface AuthRuntimeConfig {
  apiToken?: string;
  basicUser?: string;
  basicPassword?: string;
  protectReads?: boolean | string;
}

interface ResolvedAuthConfig {
  apiToken: string;
  basicUser: string;
  basicPassword: string;
  protectReads: boolean;
}

function getAuthConfig(event: H3Event): ResolvedAuthConfig {
  const runtimeConfigFn = (globalThis as { useRuntimeConfig?: (e?: H3Event) => AuthRuntimeConfig }).useRuntimeConfig;
  const rc = runtimeConfigFn ? runtimeConfigFn(event) : undefined;

  const apiToken = (rc?.apiToken || process.env.NUXT_API_TOKEN || process.env.AUDITARR_API_TOKEN || '').trim();
  const basicUser = (rc?.basicUser || process.env.NUXT_BASIC_USER || process.env.AUDITARR_BASIC_USER || '').trim();
  const basicPassword = (rc?.basicPassword || process.env.NUXT_BASIC_PASSWORD || process.env.AUDITARR_BASIC_PASSWORD || '').trim();
  const rawProtect = rc?.protectReads ?? process.env.NUXT_PROTECT_READS ?? process.env.AUDITARR_PROTECT_READS;
  const protectReads = rawProtect === true || rawProtect === 'true' || rawProtect === '1';

  return { apiToken, basicUser, basicPassword, protectReads };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

const BASIC_TOKEN_USERNAMES = new Set(['', 'tk', 'token', 'auditarr']);

export function isAuthConfigured(event: H3Event): boolean {
  const cfg = getAuthConfig(event);
  return Boolean(cfg.apiToken || (cfg.basicUser && cfg.basicPassword));
}

export function verifyOptionalApiAuth(event: H3Event): boolean {
  const cfg = getAuthConfig(event);
  const hasToken = Boolean(cfg.apiToken);
  const hasBasic = Boolean(cfg.basicUser && cfg.basicPassword);

  if (!hasToken && !hasBasic) {
    return true;
  }

  const authHeader = getHeader(event, 'authorization');
  if (authHeader) {
    const lower = authHeader.toLowerCase();
    if (lower.startsWith('bearer ')) {
      const provided = authHeader.slice(7).trim();
      return hasToken && Boolean(provided) && safeEqual(cfg.apiToken, provided);
    }
    if (lower.startsWith('basic ')) {
      const encoded = authHeader.slice(6).trim();
      if (!encoded) return false;
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const colonIdx = decoded.indexOf(':');
      if (colonIdx === -1) return false;
      const user = decoded.slice(0, colonIdx);
      const pass = decoded.slice(colonIdx + 1);
      if (hasBasic && safeEqual(cfg.basicUser, user) && safeEqual(cfg.basicPassword, pass)) {
        return true;
      }
      if (hasToken && BASIC_TOKEN_USERNAMES.has(user.toLowerCase()) && safeEqual(cfg.apiToken, pass)) {
        return true;
      }
      return false;
    }
  }

  if (hasToken) {
    const query = normalizeQueryKeys(getQuery(event));
    const queryToken = asString(query.auth) ?? '';
    if (queryToken && safeEqual(cfg.apiToken, queryToken)) {
      return true;
    }
  }

  return false;
}

export function verifyOptionalReadAuth(event: H3Event): boolean {
  const cfg = getAuthConfig(event);
  if (!cfg.protectReads) {
    return true;
  }
  return verifyOptionalApiAuth(event);
}

export function sendUnauthorized(event: H3Event): { error: string } {
  const cfg = getAuthConfig(event);
  setResponseStatus(event, 401);
  if (cfg.basicUser && cfg.basicPassword) {
    setHeader(event, 'WWW-Authenticate', 'Basic realm="AuditArr"');
  }
  return { error: 'Unauthorized' };
}
