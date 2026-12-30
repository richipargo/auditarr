import type { MessageMetadata, RichMetadata } from '../schemas/message';
import { normalizeRawPayload, normalizeTopic } from './ntfy';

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

function extractStringList(val: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of asArray(val)) {
    const str = asString(item) ?? asString(asRecord(item)?.name);
    if (str && !seen.has(str)) {
      seen.add(str);
      out.push(str);
    }
  }
  return out;
}

function extractProwlarrWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const eventType = asString(payload.eventType) ?? 'Unknown';
  const release = asRecord(payload.release);
  const instanceName = asString(payload.instanceName) ?? 'Prowlarr';
  const applicationUrl = asValidHttpUrl(payload.applicationUrl);
  const wikiUrl = asValidHttpUrl(payload.wikiUrl);

  const rich: RichMetadata = { source: 'prowlarr' };
  const tags = ['prowlarr', eventType.toLowerCase()];

  let priority = eventPriority(eventType, payload);
  let title = `${instanceName}: ${eventType}`;
  let message = asString(payload.message) ?? '';
  let click = applicationUrl;

  switch (eventType) {
    case 'Grab': {
      const releaseTitle = asString(release?.releaseTitle) ?? asString(release?.title);
      if (releaseTitle) rich.fileName = releaseTitle;

      const indexer = asString(release?.indexer);
      if (indexer) rich.indexer = indexer;

      const sizeBytes = asNumber(release?.size);
      if (sizeBytes !== undefined && sizeBytes > 0) rich.size = formatBytes(sizeBytes);

      const publishDate = asString(release?.publishDate);
      if (publishDate) rich.publishDate = publishDate;

      const categories = extractStringList(release?.categories);
      if (categories.length > 0) rich.categories = categories;

      const genres = extractStringList(release?.genres);
      if (genres.length > 0) rich.genres = genres;

      const indexerFlags = extractStringList(release?.indexerFlags);
      if (indexerFlags.length > 0) rich.indexerFlags = indexerFlags;

      const downstreamSource = asString(payload.source);
      if (downstreamSource) {
        rich.source = downstreamSource;
        const lowerSource = downstreamSource.toLowerCase();
        if (lowerSource !== 'prowlarr') {
          tags.push(lowerSource);
        }
      }

      const grabTrigger = asString(payload.trigger);
      if (grabTrigger) rich.grabTrigger = grabTrigger;

      const host = asString(payload.host);
      if (host) rich.host = host;

      const downloadClient = asString(payload.downloadClient);
      if (downloadClient) rich.downloadClient = downloadClient;

      const downloadClientType = asString(payload.downloadClientType);
      if (downloadClientType) rich.downloadClientType = downloadClientType;

      const downloadId = asString(payload.downloadId);
      if (downloadId) rich.downloadId = downloadId;

      for (const flag of indexerFlags) {
        tags.push(flag.toLowerCase());
      }

      priority = 3;
      title = releaseTitle ? `Release Grabbed: ${releaseTitle}` : 'Release Grabbed';
      if (!message) {
        message = [
          releaseTitle ?? 'Release grabbed',
          indexer ? `Indexer: ${indexer}` : '',
          downstreamSource ? `App: ${downstreamSource}` : '',
          categories.length > 0 ? `Categories: ${categories.join(', ')}` : '',
          rich.size ? `Size: ${rich.size}` : '',
          downloadClient ? `Download Client: ${downloadClient}` : '',
          indexerFlags.length > 0 ? `Flags: ${indexerFlags.join(', ')}` : '',
        ].filter(Boolean).join('\n');
      }
      break;
    }
    case 'Health': {
      const level = asString(payload.level);
      const lowerLevel = level?.toLowerCase();
      if (lowerLevel === 'error') priority = 5;
      else if (lowerLevel === 'warning') priority = 4;
      else if (lowerLevel === 'notice') priority = 3;
      else priority = 4;

      const healthType = asString(payload.type);
      if (healthType) rich.healthType = healthType;
      if (wikiUrl) rich.wikiUrl = wikiUrl;

      tags.push('health');
      if (lowerLevel) tags.push(lowerLevel);

      title = `${instanceName} Health ${level ?? 'Warning'}`;
      if (!message) message = healthType ?? 'Health check issue reported';
      click = applicationUrl ?? wikiUrl;
      break;
    }
    case 'HealthRestored': {
      const healthType = asString(payload.type);
      if (healthType) rich.healthType = healthType;
      if (wikiUrl) rich.wikiUrl = wikiUrl;

      tags.push('health');
      priority = 2;
      title = `${instanceName} Health Restored`;
      if (!message) message = healthType ?? 'Health check recovered';
      click = applicationUrl ?? wikiUrl;
      break;
    }
    case 'ApplicationUpdate': {
      const previousVersion = asString(payload.previousVersion);
      const newVersion = asString(payload.newVersion);
      if (previousVersion) rich.previousVersion = previousVersion;
      if (newVersion) rich.newVersion = newVersion;

      priority = 2;
      title = `${instanceName} Updated`;
      if (!message) message = `Updated from ${previousVersion ?? '?'} to ${newVersion ?? '?'}`;
      break;
    }
    case 'Test':
      priority = 2;
      title = `${instanceName} Webhook Test`;
      if (!message) message = 'Test webhook received from Prowlarr.';
      break;
    default:
      if (!message) message = `Prowlarr event: ${eventType}`;
  }

  return {
    topic,
    message,
    metadata: {
      title,
      priority,
      tags: Array.from(new Set(tags)),
      click,
      metadata: rich,
    },
  };
}

function parseKeyValueLines(text?: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!text) return map;
  for (const rawLine of text.split(/\r?\n/)) {
    const cleaned = rawLine.trim().replace(/^-\s+/, '');
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = cleaned.slice(0, colonIdx).trim().toLowerCase();
    const value = cleaned.slice(colonIdx + 1).trim();
    if (key && value && !map.has(key)) {
      map.set(key, value);
    }
  }
  return map;
}

function ignoreNA(value?: string): string | undefined {
  if (!value) return undefined;
  return value.toLowerCase() === 'n/a' ? undefined : value;
}

function extractZerobyteWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const eventLower = asString(payload.event)?.toLowerCase();
  const phaseLower = asString(payload.phase)?.toLowerCase();
  const click = asValidHttpUrl(payload.url) ?? asValidHttpUrl(payload.applicationUrl);

  if (eventLower === 'backup.pre' || eventLower === 'backup.post' || phaseLower === 'pre' || phaseLower === 'post') {
    const backupPhase = phaseLower === 'pre' || phaseLower === 'post'
      ? phaseLower
      : (eventLower === 'backup.pre' ? 'pre' : 'post');
    const eventName = eventLower === 'backup.pre' || eventLower === 'backup.post'
      ? eventLower
      : `backup.${backupPhase}`;
    const sourcePath = asString(payload.sourcePath);
    const jobId = asString(payload.jobId);
    const schedule = asString(payload.scheduleName) ?? asString(payload.scheduleId);
    const scheduleId = asString(payload.scheduleId);
    const organizationId = asString(payload.organizationId);
    const status = asString(payload.status)?.toLowerCase() ?? (backupPhase === 'pre' ? 'started' : undefined);
    const errorDetail = asString(payload.error);

    const rich: RichMetadata = {
      source: 'zerobyte',
      backupPhase,
      eventName,
    };
    if (jobId) rich.jobId = jobId;
    if (schedule) rich.schedule = schedule;
    if (sourcePath) rich.filePath = sourcePath;
    if (status) rich.status = status;

    const tags = ['zerobyte', 'backup', backupPhase];
    let priority: number;
    let title: string;

    if (backupPhase === 'pre') {
      priority = 2;
      title = sourcePath ? `Zerobyte Pre-Backup: ${sourcePath}` : 'Zerobyte Pre-Backup Hook';
    }
    else {
      if (status) tags.push(status);
      let statusLabel: string;
      switch (status) {
        case 'error':
          priority = 5;
          statusLabel = 'Failed';
          break;
        case 'warning':
          priority = 4;
          statusLabel = 'Warning';
          break;
        case 'cancelled':
          priority = 4;
          statusLabel = 'Cancelled';
          break;
        case 'success':
          priority = 2;
          statusLabel = 'Succeeded';
          break;
        default:
          priority = 3;
          statusLabel = 'Completed';
          break;
      }
      title = sourcePath ? `Zerobyte Post-Backup ${statusLabel}: ${sourcePath}` : `Zerobyte Post-Backup ${statusLabel}`;
    }

    const message = asString(payload.message) ?? [
      `Phase: ${backupPhase}`,
      status ? `Status: ${status}` : '',
      sourcePath ? `Source path: ${sourcePath}` : '',
      jobId ? `Job ID: ${jobId}` : '',
      scheduleId ? `Schedule ID: ${scheduleId}` : '',
      organizationId ? `Organization ID: ${organizationId}` : '',
      errorDetail ? `Error: ${errorDetail}` : '',
    ].filter(Boolean).join('\n');

    return {
      topic,
      message,
      metadata: {
        title,
        priority,
        tags: Array.from(new Set(tags)),
        click,
        metadata: rich,
      },
    };
  }

  const rawTitle = asString(payload.title) ?? asString(payload.subject);
  const rawMessage = asString(payload.message) ?? asString(payload.body) ?? asString(payload.text);
  const fields = parseKeyValueLines(rawMessage);

  const rich: RichMetadata = { source: 'zerobyte' };

  const volume = fields.get('volume') ?? asString(payload.volume) ?? asString(payload.volumeName);
  if (volume) rich.volume = volume;

  const sourceRepo = fields.get('source repository');
  const mirrorRepo = fields.get('mirror repository');
  const repository = fields.get('repository')
    ?? (sourceRepo && mirrorRepo ? `${sourceRepo} → ${mirrorRepo}` : (sourceRepo ?? mirrorRepo))
    ?? asString(payload.repository)
    ?? asString(payload.repositoryName);
  if (repository) rich.repository = repository;

  const schedule = fields.get('schedule') ?? asString(payload.schedule) ?? asString(payload.scheduleName);
  if (schedule) rich.schedule = schedule;

  const duration = ignoreNA(fields.get('duration') ?? fields.get('total duration')) ?? asString(payload.duration);
  if (duration) rich.duration = duration;

  let size = fields.get('size') ?? fields.get('total bytes processed') ?? fields.get('data added');
  if (!size) {
    if (typeof payload.size === 'number' && Number.isFinite(payload.size) && payload.size > 0) {
      size = formatBytes(payload.size);
    }
    else {
      size = asString(payload.size);
    }
  }
  if (size) rich.size = size;

  const filesProcessed = fields.get('files') ?? fields.get('total files processed');
  if (filesProcessed) rich.filesProcessed = filesProcessed;

  const snapshotId = ignoreNA(fields.get('snapshot')) ?? asString(payload.snapshotId);
  if (snapshotId) rich.snapshotId = snapshotId;

  const classifyText = [rawTitle, asString(payload.status), asString(payload.eventType)]
    .filter((s): s is string => Boolean(s))
    .join(' ')
    .toLowerCase();

  let priority = 3;
  let tags: string[] = ['zerobyte', 'backup'];

  if (classifyText.includes('mirror sync failed')) {
    rich.eventName = 'mirror_sync_failure';
    rich.status = 'failure';
    priority = 5;
    tags = ['zerobyte', 'backup', 'mirror', 'failure'];
  }
  else if (classifyText.includes('failed') || classifyText.includes('failure') || classifyText.includes('error')) {
    rich.eventName = 'failure';
    rich.status = 'failure';
    priority = 5;
    tags = ['zerobyte', 'backup', 'failure'];
  }
  else if (classifyText.includes('completed with warnings') || classifyText.includes('warning')) {
    rich.eventName = 'warning';
    rich.status = 'warning';
    priority = 4;
    tags = ['zerobyte', 'backup', 'warning'];
  }
  else if (classifyText.includes('completed successfully') || classifyText.includes('success')) {
    rich.eventName = 'success';
    rich.status = 'success';
    priority = 2;
    tags = ['zerobyte', 'backup', 'success'];
  }
  else if (classifyText.includes('started') || classifyText.includes('start')) {
    rich.eventName = 'start';
    rich.status = 'started';
    priority = 2;
    tags = ['zerobyte', 'backup', 'start'];
  }
  else if (classifyText.includes('test notification') || classifyText.includes('test')) {
    rich.eventName = 'test';
    rich.status = 'test';
    priority = 2;
    tags = ['zerobyte', 'test'];
  }

  return {
    topic,
    message: rawMessage ?? rawTitle ?? 'Zerobyte backup notification',
    metadata: {
      title: rawTitle ?? 'Zerobyte Notification',
      priority,
      tags: Array.from(new Set(tags)),
      click,
      metadata: rich,
    },
  };
}

function extractPortabaseWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const eventName = asString(payload.event);
  const eventLower = eventName?.toLowerCase();
  const levelLower = asString(payload.level)?.toLowerCase();
  const data = asRecord(payload.data);

  let priority: number;
  switch (levelLower) {
    case 'critical':
      priority = 5;
      break;
    case 'error':
    case 'warning':
      priority = 4;
      break;
    case 'info':
      priority = 2;
      break;
    default:
      if (eventLower?.startsWith('error_')) priority = 5;
      else if (eventLower?.startsWith('success_') || eventLower === 'weekly_report') priority = 2;
      else priority = 3;
      break;
  }

  const rich: RichMetadata = { source: 'portabase' };
  if (eventName) rich.eventName = eventName;
  if (levelLower) rich.level = levelLower;

  const timestamp = asString(payload.timestamp) ?? asString(data?.occurredAt);
  if (timestamp) rich.timestamp = timestamp;

  const databaseName = asString(data?.databaseName);
  const agent = asString(data?.agent);
  const host = asString(data?.host);
  const actor = asString(data?.actor);
  const target = asString(data?.target);
  const status = asString(data?.outcome)
    ?? asString(data?.status)
    ?? (eventLower?.startsWith('success_') ? 'success' : eventLower?.startsWith('error_') ? 'error' : undefined);

  if (databaseName) rich.databaseName = databaseName;
  if (agent) rich.agent = agent;
  if (host) rich.host = host;
  if (actor) rich.actor = actor;
  if (target) rich.target = target;
  if (status) rich.status = status;

  if (typeof data?.size === 'number' && Number.isFinite(data.size) && data.size > 0) {
    rich.size = formatBytes(data.size);
  }
  else {
    const sizeStr = asString(data?.size);
    if (sizeStr) rich.size = sizeStr;
  }

  if (typeof data?.duration === 'number' && Number.isFinite(data.duration)) {
    rich.duration = `${Math.round(data.duration)}s`;
  }
  else {
    const durationStr = asString(data?.duration);
    if (durationStr) rich.duration = durationStr;
  }

  const baseTitle = asString(payload.title) ?? (eventName ? `Portabase: ${eventName}` : 'Portabase Notification');
  const contextSubject = rich.databaseName ?? rich.agent ?? rich.target;
  const title = contextSubject && !baseTitle.toLowerCase().includes(contextSubject.toLowerCase())
    ? `${baseTitle}: ${contextSubject}`
    : baseTitle;

  const baseMessage = asString(payload.message) ?? (eventName ? `Portabase event: ${eventName}` : 'Portabase notification');
  const errorDetail = asString(data?.error);
  const message = errorDetail && !baseMessage.toLowerCase().includes(errorDetail.toLowerCase())
    ? `${baseMessage}\nError: ${errorDetail}`
    : baseMessage;

  const tags = ['portabase'];
  if (eventLower) {
    tags.push(eventLower);
    if (eventLower.includes('backup')) tags.push('backup');
    if (eventLower.includes('restore')) tags.push('restore');
    if (eventLower.includes('health')) tags.push('health');
    if (eventLower === 'audit_alert') tags.push('audit');
    if (eventLower === 'weekly_report') tags.push('report');
  }
  else if (baseTitle.toLowerCase().includes('test')) {
    tags.push('test');
  }
  if (levelLower) tags.push(levelLower);

  const click = asValidHttpUrl(payload.url) ?? asValidHttpUrl(data?.url);

  return {
    topic,
    message,
    metadata: {
      title,
      priority,
      tags: Array.from(new Set(tags)),
      click,
      metadata: rich,
    },
  };
}

function extractShelfmarkWebhook(topic: string, payload: JsonRecord): ParsedWebhook {
  const rawTitle = asString(payload.title) ?? asString(payload.subject);
  const rawMessage = asString(payload.message) ?? asString(payload.body) ?? asString(payload.text);
  const rawType = asString(payload.type)?.toLowerCase();
  const firstLine = rawMessage?.split(/\r?\n/)[0]?.trim() ?? '';

  let eventName: string | undefined;
  let parsedActor: string | undefined;
  let parsedBookTitle: string | undefined;
  let parsedAuthor: string | undefined;

  const requestedMatch = firstLine.match(/^(.+?)\s+requested\s+"(.+)"\s+by\s+(.+)$/i);
  const approvedMatch = firstLine.match(/^Request for "(.+)" by (.+?) was approved\.?$/i);
  const rejectedMatch = firstLine.match(/^Request for "(.+)" by (.+?) was rejected\.?$/i);
  const downloadedMatch = firstLine.match(/^"(.+)" by (.+?) downloaded successfully\.?$/i);
  const failedMatch = firstLine.match(/^Failed to download "(.+)" by (.+?)\.?$/i);

  if (requestedMatch) {
    parsedActor = requestedMatch[1]?.trim();
    parsedBookTitle = requestedMatch[2]?.trim();
    parsedAuthor = requestedMatch[3]?.trim();
    eventName = parsedBookTitle?.toLowerCase() === 'shelfmark test notification'
      && parsedActor?.toLowerCase() === 'shelfmark'
      ? 'test'
      : 'request_created';
  }
  else if (approvedMatch) {
    eventName = 'request_fulfilled';
    parsedBookTitle = approvedMatch[1]?.trim();
    parsedAuthor = approvedMatch[2]?.trim();
  }
  else if (rejectedMatch) {
    eventName = 'request_rejected';
    parsedBookTitle = rejectedMatch[1]?.trim();
    parsedAuthor = rejectedMatch[2]?.trim();
  }
  else if (downloadedMatch) {
    eventName = 'download_complete';
    parsedBookTitle = downloadedMatch[1]?.trim();
    parsedAuthor = downloadedMatch[2]?.trim();
  }
  else if (failedMatch) {
    eventName = 'download_failed';
    parsedBookTitle = failedMatch[1]?.trim();
    parsedAuthor = failedMatch[2]?.trim();
  }
  else {
    eventName = asString(payload.event)?.toLowerCase();
    if (!eventName && rawTitle) {
      const titleLower = rawTitle.toLowerCase();
      if (titleLower.includes('test')) eventName = 'test';
      else if (titleLower.includes('new request')) eventName = 'request_created';
      else if (titleLower.includes('request approved')) eventName = 'request_fulfilled';
      else if (titleLower.includes('request rejected')) eventName = 'request_rejected';
      else if (titleLower.includes('download complete')) eventName = 'download_complete';
      else if (titleLower.includes('download failed')) eventName = 'download_failed';
    }
  }

  const rich: RichMetadata = {
    source: asString(payload.source) ?? 'shelfmark',
  };
  if (eventName) rich.eventName = eventName;
  if (rawType) rich.level = rawType;

  const bookTitle = parsedBookTitle ?? asString(payload.bookTitle);
  const author = parsedAuthor ?? asString(payload.author);
  const actor = parsedActor ?? asString(payload.username) ?? asString(payload.actor);
  const format = asString(payload.format);
  const contentType = asString(payload.contentType) ?? asString(payload.content_type);

  if (bookTitle) rich.bookTitle = bookTitle;
  if (author) rich.author = author;
  if (actor) rich.actor = actor;
  if (format) rich.format = format;
  if (contentType) rich.contentType = contentType;

  let priority: number;
  let tags: string[];

  switch (eventName) {
    case 'test':
      priority = 2;
      rich.status = 'test';
      tags = ['shelfmark', 'test'];
      break;
    case 'download_failed':
      priority = 5;
      rich.status = 'failed';
      tags = ['shelfmark', 'books', 'download', 'failed'];
      break;
    case 'request_rejected':
      priority = 4;
      rich.status = 'rejected';
      tags = ['shelfmark', 'books', 'request', 'rejected'];
      break;
    case 'download_complete':
      priority = 3;
      rich.status = 'completed';
      tags = ['shelfmark', 'books', 'download', 'completed'];
      break;
    case 'request_fulfilled':
      priority = 3;
      rich.status = 'approved';
      tags = ['shelfmark', 'books', 'request', 'approved'];
      break;
    case 'request_created':
      priority = 3;
      rich.status = 'requested';
      tags = ['shelfmark', 'books', 'request'];
      break;
    default:
      if (rawType === 'failure') priority = 5;
      else if (rawType === 'warning') priority = 4;
      else if (rawType === 'info') priority = 2;
      else priority = 3;
      tags = ['shelfmark', 'books', ...(rawType ? [rawType] : [])];
      break;
  }

  if (rich.contentType && eventName !== 'test') {
    tags.push(rich.contentType.toLowerCase());
  }

  const baseTitle = rawTitle ?? 'Shelfmark Notification';
  let title: string;
  if (eventName === 'test') {
    title = 'Shelfmark Test Notification';
  }
  else if (rich.bookTitle && !baseTitle.toLowerCase().includes(rich.bookTitle.toLowerCase())) {
    title = `${baseTitle}: ${rich.bookTitle}`;
  }
  else {
    title = baseTitle;
  }

  const click = asValidHttpUrl(payload.url) ?? asValidHttpUrl(payload.applicationUrl);

  return {
    topic,
    message: rawMessage ?? rawTitle ?? 'Shelfmark notification',
    metadata: {
      title,
      priority,
      tags: Array.from(new Set(tags)),
      click,
      metadata: rich,
    },
  };
}

export function parseArrWebhook(source: string, payload: JsonRecord): ParsedWebhook {
  const topic = normalizeTopic(source);
  let parsed: ParsedWebhook;
  if (topic === 'sonarr') parsed = extractSonarrWebhook(topic, payload);
  else if (topic === 'radarr') parsed = extractRadarrWebhook(topic, payload);
  else if (topic === 'prowlarr') parsed = extractProwlarrWebhook(topic, payload);
  else if (topic === 'zerobyte') parsed = extractZerobyteWebhook(topic, payload);
  else if (topic === 'portabase') parsed = extractPortabaseWebhook(topic, payload);
  else if (topic === 'shelfmark') parsed = extractShelfmarkWebhook(topic, payload);
  else parsed = extractGenericWebhook(topic, payload);

  parsed.metadata.metadata = {
    ...parsed.metadata.metadata,
    rawPayload: normalizeRawPayload(payload),
  };

  return parsed;
}
