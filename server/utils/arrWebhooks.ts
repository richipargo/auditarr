import type { MessageMetadata, RichMetadata } from '../schemas/message';
import { normalizeTopic } from './ntfy';

export interface ParsedWebhook {
  topic: string;
  message: string;
  metadata: MessageMetadata;
}

type JsonRecord = Record<string, unknown>;

function asRecord(val: unknown): JsonRecord | undefined {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
    ? val as JsonRecord
    : undefined;
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function asString(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return undefined;
}

function asNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asValidHttpUrl(val: unknown): string | undefined {
  const str = asString(val);
  if (!str) return undefined;
  try {
    const url = new URL(str);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  }
  catch {
    return undefined;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${unitIdx === 0 ? Math.round(value) : value.toFixed(2)} ${units[unitIdx]}`;
}

function extractImages(entity?: JsonRecord): { poster?: string; fanart?: string; banner?: string } {
  const result: { poster?: string; fanart?: string; banner?: string } = {};
  if (!entity) return result;
  for (const rawImg of asArray(entity.images)) {
    const img = asRecord(rawImg);
    if (!img) continue;
    const coverType = asString(img.coverType)?.toLowerCase();
    const url = asValidHttpUrl(img.remoteUrl) ?? asValidHttpUrl(img.url);
    if (!url) continue;
    if (coverType === 'poster' && !result.poster) result.poster = url;
    else if (coverType === 'fanart' && !result.fanart) result.fanart = url;
    else if (coverType === 'banner' && !result.banner) result.banner = url;
  }
  return result;
}

function eventPriority(eventType: string, payload: JsonRecord): number {
  const lower = eventType.toLowerCase();
  if (lower === 'manualinteractionrequired') return 5;
  if (lower === 'health') {
    const level = asString(payload.level)?.toLowerCase();
    return level === 'error' ? 5 : 4;
  }
  if (lower === 'grab') return 3;
  if (lower === 'download') return 3;
  if (lower === 'healthrestored') return 2;
  if (lower === 'rename' || lower === 'applicationupdate' || lower === 'test') return 2;
  if (lower.includes('delete')) return 4;
  return 3;
}

function extractCustomFormats(payload: JsonRecord, rich: RichMetadata): void {
  const cfInfo = asRecord(payload.customFormatInfo);
  if (!cfInfo) return;
  const formats = asArray(cfInfo.customFormats)
    .map(item => asString(asRecord(item)?.name))
    .filter((name): name is string => Boolean(name));
  if (formats.length > 0) {
    rich.customFormat = formats.join(', ');
  }
  const score = asNumber(cfInfo.customFormatScore);
  if (score !== undefined) {
    rich.customFormatScore = score;
  }
}

function extractSonarrWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const eventType = asString(payload.eventType) ?? 'Unknown';
  const series = asRecord(payload.series);
  const episodes = asArray(payload.episodes);
  const firstEpisode = asRecord(episodes[0]);
  const release = asRecord(payload.release);
  const episodeFile = asRecord(payload.episodeFile);
  const deletedFiles = asArray(payload.deletedFiles);
  const firstDeleted = asRecord(deletedFiles[0]);

  const rich: RichMetadata = { source: 'sonarr' };
  const tags = ['tv', eventType.toLowerCase()];

  const seriesTitle = asString(series?.title);
  if (seriesTitle) rich.seriesName = seriesTitle;

  const seasonNum = asNumber(firstEpisode?.seasonNumber);
  const episodeNum = asNumber(firstEpisode?.episodeNumber);
  if (seasonNum !== undefined) rich.seasonNumber = String(seasonNum);
  if (episodeNum !== undefined) rich.episodeNumber = String(episodeNum);

  const episodeTitle = asString(firstEpisode?.title);
  if (episodeTitle) rich.episodeTitle = episodeTitle;

  const imdbId = asString(series?.imdbId);
  const tvdbId = asString(series?.tvdbId);
  const tmdbId = asString(series?.tmdbId);
  if (imdbId) rich.imdbId = imdbId;
  if (tvdbId) rich.tvdbId = tvdbId;
  if (tmdbId) rich.tmdbId = tmdbId;

  const images = extractImages(series);
  if (images.poster) rich.poster = images.poster;
  if (images.fanart) rich.fanart = images.fanart;
  if (images.banner) rich.banner = images.banner;

  const quality = asString(release?.quality) ?? asString(episodeFile?.quality) ?? asString(firstDeleted?.quality);
  if (quality) rich.quality = quality;

  const sizeBytes = asNumber(release?.size) ?? asNumber(episodeFile?.size) ?? asNumber(firstDeleted?.size);
  if (sizeBytes !== undefined && sizeBytes > 0) rich.size = formatBytes(sizeBytes);

  const releaseGroup = asString(release?.releaseGroup) ?? asString(episodeFile?.releaseGroup);
  if (releaseGroup) rich.releaseGroup = releaseGroup;

  const indexer = asString(release?.indexer);
  if (indexer) rich.indexer = indexer;

  const downloadClient = asString(payload.downloadClient);
  if (downloadClient) rich.downloadClient = downloadClient;

  const filePath = asString(episodeFile?.path) ?? asString(firstDeleted?.path);
  const fileName = asString(episodeFile?.relativePath) ?? asString(release?.releaseTitle) ?? asString(firstDeleted?.relativePath);
  if (filePath) rich.filePath = filePath;
  if (fileName) rich.fileName = fileName;

  extractCustomFormats(payload, rich);

  const epLabel = seasonNum !== undefined && episodeNum !== undefined
    ? `S${String(seasonNum).padStart(2, '0')}E${String(episodeNum).padStart(2, '0')}`
    : '';
  const subject = [seriesTitle, epLabel].filter(Boolean).join(' ');

  let title = `Sonarr: ${eventType}`;
  let message = asString(payload.message) ?? '';

  switch (eventType) {
    case 'Grab':
      title = subject ? `Episode Grabbed: ${subject}` : 'Episode Grabbed';
      if (!message) {
        message = [
          release?.releaseTitle ? String(release.releaseTitle) : subject || 'Episode grabbed',
          rich.quality ? `Quality: ${rich.quality}` : '',
          rich.indexer ? `Indexer: ${rich.indexer}` : '',
          rich.size ? `Size: ${rich.size}` : '',
        ].filter(Boolean).join('\n');
      }
      break;
    case 'Download': {
      const isUpgrade = Boolean(payload.isUpgrade);
      title = subject
        ? `Episode ${isUpgrade ? 'Upgraded' : 'Downloaded'}: ${subject}`
        : `Episode ${isUpgrade ? 'Upgraded' : 'Downloaded'}`;
      if (isUpgrade) tags.push('upgrade');
      if (!message) {
        message = [
          episodeTitle ? `${subject} "${episodeTitle}"` : subject || 'Episode imported',
          rich.quality ? `Quality: ${rich.quality}` : '',
          rich.size ? `Size: ${rich.size}` : '',
          rich.releaseGroup ? `Group: ${rich.releaseGroup}` : '',
        ].filter(Boolean).join('\n');
      }
      break;
    }
    case 'Health':
      title = `Sonarr Health ${asString(payload.level) ?? 'Warning'}`;
      tags.push('health');
      if (!message) message = asString(payload.type) ?? 'Health check issue reported';
      break;
    case 'HealthRestored':
      title = 'Sonarr Health Restored';
      tags.push('health');
      if (!message) message = asString(payload.type) ?? 'Health check recovered';
      break;
    case 'SeriesAdd':
      title = seriesTitle ? `Series Added: ${seriesTitle}` : 'Series Added';
      if (!message) message = `${seriesTitle ?? 'Series'} was added to Sonarr.`;
      break;
    case 'SeriesDelete':
      title = seriesTitle ? `Series Deleted: ${seriesTitle}` : 'Series Deleted';
      if (!message) message = `${seriesTitle ?? 'Series'} was removed from Sonarr.`;
      break;
    case 'ManualInteractionRequired':
      title = subject ? `Manual Interaction Required: ${subject}` : 'Manual Interaction Required';
      tags.push('warning');
      if (!message) message = 'Manual intervention required to import release.';
      break;
    case 'ApplicationUpdate':
      title = 'Sonarr Updated';
      if (!message) message = `Updated from ${asString(payload.previousVersion) ?? '?'} to ${asString(payload.newVersion) ?? '?'}`;
      break;
    case 'Test':
      title = 'Sonarr Webhook Test';
      if (!message) message = 'Test webhook received from Sonarr.';
      break;
    default:
      if (subject) title = `${eventType}: ${subject}`;
      if (!message) message = `Sonarr event: ${eventType}`;
  }

  const metadata: MessageMetadata = {
    title,
    priority: eventPriority(eventType, payload),
    tags: Array.from(new Set(tags)),
    click: asValidHttpUrl(payload.applicationUrl),
    metadata: rich,
  };

  return { topic, message, metadata };
}

function extractRadarrWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const eventType = asString(payload.eventType) ?? 'Unknown';
  const movie = asRecord(payload.movie);
  const release = asRecord(payload.release);
  const movieFile = asRecord(payload.movieFile);

  const rich: RichMetadata = { source: 'radarr' };
  const tags = ['movie', eventType.toLowerCase()];

  const movieTitle = asString(movie?.title);
  const movieYear = asNumber(movie?.year);
  if (movieTitle) rich.movieTitle = movieTitle;
  if (movieYear !== undefined) rich.movieYear = String(movieYear);

  const imdbId = asString(movie?.imdbId);
  const tmdbId = asString(movie?.tmdbId);
  if (imdbId) rich.imdbId = imdbId;
  if (tmdbId) rich.tmdbId = tmdbId;

  const images = extractImages(movie);
  if (images.poster) rich.poster = images.poster;
  if (images.fanart) rich.fanart = images.fanart;
  if (images.banner) rich.banner = images.banner;

  const quality = asString(release?.quality) ?? asString(movieFile?.quality);
  if (quality) rich.quality = quality;

  const sizeBytes = asNumber(release?.size) ?? asNumber(movieFile?.size);
  if (sizeBytes !== undefined && sizeBytes > 0) rich.size = formatBytes(sizeBytes);

  const releaseGroup = asString(release?.releaseGroup) ?? asString(movieFile?.releaseGroup);
  if (releaseGroup) rich.releaseGroup = releaseGroup;

  const indexer = asString(release?.indexer);
  if (indexer) rich.indexer = indexer;

  const downloadClient = asString(payload.downloadClient);
  if (downloadClient) rich.downloadClient = downloadClient;

  const filePath = asString(movieFile?.path);
  const fileName = asString(movieFile?.relativePath) ?? asString(release?.releaseTitle);
  if (filePath) rich.filePath = filePath;
  if (fileName) rich.fileName = fileName;

  extractCustomFormats(payload, rich);

  const subject = movieTitle
    ? (movieYear !== undefined ? `${movieTitle} (${movieYear})` : movieTitle)
    : '';

  let title = `Radarr: ${eventType}`;
  let message = asString(payload.message) ?? '';

  switch (eventType) {
    case 'Grab':
      title = subject ? `Movie Grabbed: ${subject}` : 'Movie Grabbed';
      if (!message) {
        message = [
          release?.releaseTitle ? String(release.releaseTitle) : subject || 'Movie grabbed',
          rich.quality ? `Quality: ${rich.quality}` : '',
          rich.indexer ? `Indexer: ${rich.indexer}` : '',
          rich.size ? `Size: ${rich.size}` : '',
        ].filter(Boolean).join('\n');
      }
      break;
    case 'Download': {
      const isUpgrade = Boolean(payload.isUpgrade);
      title = subject
        ? `Movie ${isUpgrade ? 'Upgraded' : 'Downloaded'}: ${subject}`
        : `Movie ${isUpgrade ? 'Upgraded' : 'Downloaded'}`;
      if (isUpgrade) tags.push('upgrade');
      if (!message) {
        message = [
          subject || 'Movie imported',
          rich.quality ? `Quality: ${rich.quality}` : '',
          rich.size ? `Size: ${rich.size}` : '',
          rich.releaseGroup ? `Group: ${rich.releaseGroup}` : '',
        ].filter(Boolean).join('\n');
      }
      break;
    }
    case 'MovieAdded':
      title = subject ? `Movie Added: ${subject}` : 'Movie Added';
      if (!message) message = `${subject || 'Movie'} was added to Radarr.`;
      break;
    case 'MovieDelete':
      title = subject ? `Movie Deleted: ${subject}` : 'Movie Deleted';
      if (!message) message = `${subject || 'Movie'} was removed from Radarr.`;
      break;
    case 'Health':
      title = `Radarr Health ${asString(payload.level) ?? 'Warning'}`;
      tags.push('health');
      if (!message) message = asString(payload.type) ?? 'Health check issue reported';
      break;
    case 'HealthRestored':
      title = 'Radarr Health Restored';
      tags.push('health');
      if (!message) message = asString(payload.type) ?? 'Health check recovered';
      break;
    case 'ManualInteractionRequired':
      title = subject ? `Manual Interaction Required: ${subject}` : 'Manual Interaction Required';
      tags.push('warning');
      if (!message) message = 'Manual intervention required to import release.';
      break;
    case 'ApplicationUpdate':
      title = 'Radarr Updated';
      if (!message) message = `Updated from ${asString(payload.previousVersion) ?? '?'} to ${asString(payload.newVersion) ?? '?'}`;
      break;
    case 'Test':
      title = 'Radarr Webhook Test';
      if (!message) message = 'Test webhook received from Radarr.';
      break;
    default:
      if (subject) title = `${eventType}: ${subject}`;
      if (!message) message = `Radarr event: ${eventType}`;
  }

  const metadata: MessageMetadata = {
    title,
    priority: eventPriority(eventType, payload),
    tags: Array.from(new Set(tags)),
    click: asValidHttpUrl(payload.applicationUrl),
    metadata: rich,
  };

  return { topic, message, metadata };
}

function extractGenericWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const eventType = asString(payload.eventType) ?? asString(payload.notification_type) ?? 'webhook';
  const subject = asString(payload.subject) ?? asString(payload.title) ?? `${topic}: ${eventType}`;
  const message = asString(payload.message) ?? asString(payload.body) ?? `${topic} event: ${eventType}`;
  const media = asRecord(payload.media);
  const rich: RichMetadata = { source: topic };

  const imdbId = asString(media?.imdbId) ?? asString(payload.imdbId);
  const tmdbId = asString(media?.tmdbId) ?? asString(payload.tmdbId);
  const tvdbId = asString(media?.tvdbId) ?? asString(payload.tvdbId);
  if (imdbId) rich.imdbId = imdbId;
  if (tmdbId) rich.tmdbId = tmdbId;
  if (tvdbId) rich.tvdbId = tvdbId;

  const image = asValidHttpUrl(payload.image) ?? asValidHttpUrl(media?.posterUrl);
  if (image) rich.image = image;

  const click = asValidHttpUrl(payload.applicationUrl) ?? asValidHttpUrl(payload.url);

  const tags = [eventType.toLowerCase()];
  if (topic) tags.unshift(topic);

  return {
    topic,
    message,
    metadata: {
      title: subject,
      priority: eventPriority(eventType, payload),
      tags: Array.from(new Set(tags)),
      click,
      metadata: rich,
    },
  };
}

export function parseArrWebhook(source: string, payload: JsonRecord): ParsedWebhook {
  const topic = normalizeTopic(source);
  if (topic === 'sonarr') return extractSonarrWebhook(topic, payload);
  if (topic === 'radarr') return extractRadarrWebhook(topic, payload);
  return extractGenericWebhook(topic, payload);
}
