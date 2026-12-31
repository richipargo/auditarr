import { z } from 'zod';

const emptyToUndefined = (val: unknown) => (val === '' || val === null ? undefined : val);
const optionalBooleanQuery = (val: unknown) => {
  if (val === 'true' || val === '1' || val === true) return true;
  if (val === 'false' || val === '0' || val === false) return false;
  if (val === '' || val === null || val === undefined) return undefined;
  return val;
};

// ntfy.sh action schema
export const actionSchema = z.object({
  action: z.string(),
  label: z.string(),
  url: z.url().optional(),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE']).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  body: z.string().optional(),
  clear: z.boolean().optional(),
});

// Rich metadata schema for *arr applications and custom data
// Supports Radarr, Sonarr, and other media server notifications
export const richMetadataSchema = z.object({
  quality: z.string().optional(),
  size: z.string().optional(),
  releaseGroup: z.string().optional(),
  indexer: z.string().optional(),
  downloadClient: z.string().optional(),
  source: z.string().optional(),
  customFormat: z.string().optional(),
  customFormatScore: z.number().optional(),

  seriesName: z.string().optional(),
  episodeTitle: z.string().optional(),
  episodeNumber: z.string().optional(),
  seasonNumber: z.string().optional(),
  movieTitle: z.string().optional(),
  movieYear: z.string().optional(),

  poster: z.url().optional(),
  fanart: z.url().optional(),
  banner: z.url().optional(),
  thumbnail: z.url().optional(),
  image: z.url().optional(),
  posterUrl: z.url().optional(),
  fanartUrl: z.url().optional(),

  imdbId: z.string().optional(),
  imdb: z.string().optional(),
  tmdbId: z.string().optional(),
  tmdb: z.string().optional(),
  tvdbId: z.string().optional(),
  tvdb: z.string().optional(),
  traktId: z.string().optional(),
  trakt: z.string().optional(),

  fileName: z.string().optional(),
  filePath: z.string().optional(),

  categories: z.array(z.string()).optional(),
  genres: z.array(z.string()).optional(),
  indexerFlags: z.array(z.string()).optional(),
  grabTrigger: z.string().optional(),
  host: z.string().optional(),
  downloadClientType: z.string().optional(),
  downloadId: z.string().optional(),
  publishDate: z.string().optional(),
  wikiUrl: z.url().optional(),
  healthType: z.string().optional(),
  previousVersion: z.string().optional(),
  newVersion: z.string().optional(),

  eventName: z.string().optional(),
  level: z.string().optional(),
  status: z.string().optional(),
  volume: z.string().optional(),
  repository: z.string().optional(),
  schedule: z.string().optional(),
  snapshotId: z.string().optional(),
  jobId: z.string().optional(),
  backupPhase: z.string().optional(),
  duration: z.string().optional(),
  filesProcessed: z.string().optional(),
  databaseName: z.string().optional(),
  agent: z.string().optional(),
  actor: z.string().optional(),
  target: z.string().optional(),

  bookTitle: z.string().optional(),
  author: z.string().optional(),
  format: z.string().optional(),
  contentType: z.string().optional(),

  attach: z.url().optional(),
  filename: z.string().optional(),
  line: z.string().optional(),
  timestamp: z.string().optional(),

  rawPayload: z.record(z.string(), z.unknown()).optional(),
});

// Message metadata schema (for incoming messages)
export const messageMetadataSchema = z.object({
  title: z.string().optional(),
  priority: z.number().int().min(1).max(5).optional(),
  tags: z.array(z.string()).optional(),
  click: z.url().optional(),
  icon: z.url().optional(),
  actions: z.array(actionSchema).optional(),
  // Rich metadata for *arr apps and custom data
  metadata: richMetadataSchema.optional(),
});

// Message response schema (what the API returns)
export const messageResponseSchema = z.object({
  id: z.string(),
  time: z.string(), // ISO 8601 datetime string
  topic: z.string(),
  message: z.string(),
  title: z.string().optional(),
  priority: z.number().int().min(1).max(5),
  tags: z.array(z.string()).optional(),
  click: z.url().optional(),
  icon: z.url().optional(),
  actions: z.array(actionSchema).optional(),
  event: z.string(),
  acknowledgedAt: z.string().optional(),
  // Rich metadata for *arr applications
  metadata: richMetadataSchema.optional(),
});

// Array of messages
export const messagesArraySchema = z.array(messageResponseSchema);

// Paginated messages response
export const messagesPageSchema = z.object({
  messages: messagesArraySchema,
  total: z.number().int().min(0),
  limit: z.number().int().min(1),
  offset: z.number().int().min(0),
  highPriorityCount: z.number().int().min(0),
  recentCount: z.number().int().min(0),
});

// Topics and tags arrays
export const topicsArraySchema = z.array(z.string());
export const tagsArraySchema = z.array(z.string());

// Message filters schema (query parameters)
export const messageFiltersSchema = z.object({
  topic: z.string().optional(),
  search: z.string().optional(),
  tag: z.string().optional(),
  priority: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(5).optional()),
  minPriority: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(5).optional()),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  acknowledged: z.preprocess(optionalBooleanQuery, z.boolean().optional()),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// Export query schema (same filters + format + larger row limit)
export const exportQuerySchema = z.object({
  topic: z.string().optional(),
  search: z.string().optional(),
  tag: z.string().optional(),
  priority: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(5).optional()),
  minPriority: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(5).optional()),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  acknowledged: z.preprocess(optionalBooleanQuery, z.boolean().optional()),
  format: z.enum(['json', 'csv']).default('json'),
  limit: z.coerce.number().int().min(1).max(10000).default(5000),
});

// Acknowledge message schemas
export const acknowledgeMessageBodySchema = z.object({
  acknowledged: z.boolean().default(true),
});

export const bulkAcknowledgeMessagesBodySchema = z.object({
  acknowledged: z.boolean().default(true),
  ids: z.array(z.coerce.number().int().positive()).min(1).max(500).optional(),
  topic: z.string().optional(),
  minPriority: z.coerce.number().int().min(1).max(5).optional(),
  all: z.boolean().optional(),
});

// Bulk delete query and body schemas
export const deleteMessagesQuerySchema = z.object({
  topic: z.string().optional(),
  olderThanDays: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  all: z.preprocess(
    val => (val === 'true' || val === '1' || val === true ? true : undefined),
    z.boolean().optional(),
  ),
});

export const deleteMessagesBodySchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(500),
});

// Health response schema
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['connected', 'disconnected']),
  version: z.string().optional(),
  messageCount: z.number().int().min(0).optional(),
  uptimeSeconds: z.number().min(0),
  timestamp: z.string(),
});

// Topic messages query parameters
export const topicMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

// Priority name mapping
export const priorityNameSchema = z.enum(['min', 'low', 'default', 'high', 'urgent', 'critical', 'max']);

// Dashboard analytics schemas
export const dashboardRangeSchema = z.enum(['24h', '7d', '30d', 'all']).default('7d');

export const dashboardQuerySchema = z.object({
  range: dashboardRangeSchema,
});

export const topicBreakdownItemSchema = z.object({
  topic: z.string(),
  count: z.number().int().min(0),
  highPriorityCount: z.number().int().min(0),
  urgentCount: z.number().int().min(0),
  lastMessageAt: z.string(),
});

export const priorityBreakdownItemSchema = z.object({
  priority: z.number().int().min(1).max(5),
  count: z.number().int().min(0),
});

export const tagBreakdownItemSchema = z.object({
  tag: z.string(),
  count: z.number().int().min(0),
});

export const timelineBucketSchema = z.object({
  bucket: z.string(),
  total: z.number().int().min(0),
  highPriority: z.number().int().min(0),
  urgent: z.number().int().min(0),
});

export const dashboardStatsSchema = z.object({
  range: dashboardRangeSchema,
  rangeStart: z.string().nullable(),
  generatedAt: z.string(),
  summary: z.object({
    totalInRange: z.number().int().min(0),
    previousPeriodTotal: z.number().int().min(0).nullable(),
    totalAllTime: z.number().int().min(0),
    activeTopics: z.number().int().min(0),
    highPriorityCount: z.number().int().min(0),
    urgentCount: z.number().int().min(0),
    unacknowledgedHighPriorityCount: z.number().int().min(0),
    unacknowledgedUrgentCount: z.number().int().min(0),
    last24hCount: z.number().int().min(0),
  }),
  timelineGranularity: z.enum(['hour', 'day']),
  timeline: z.array(timelineBucketSchema),
  byTopic: z.array(topicBreakdownItemSchema),
  byPriority: z.array(priorityBreakdownItemSchema),
  topTags: z.array(tagBreakdownItemSchema),
  recentHighPriority: messagesArraySchema,
  recentMessages: messagesArraySchema,
});

// Export types inferred from schemas
export type Action = z.infer<typeof actionSchema>;
export type RichMetadata = z.infer<typeof richMetadataSchema>;
export type MessageMetadata = z.infer<typeof messageMetadataSchema>;
export type MessageResponse = z.infer<typeof messageResponseSchema>;
export type MessagesPage = z.infer<typeof messagesPageSchema>;
export type MessageFilters = z.infer<typeof messageFiltersSchema>;
export type ExportQuery = z.infer<typeof exportQuerySchema>;
export type DeleteMessagesQuery = z.infer<typeof deleteMessagesQuerySchema>;
export type DeleteMessagesBody = z.infer<typeof deleteMessagesBodySchema>;
export type AcknowledgeMessageBody = z.infer<typeof acknowledgeMessageBodySchema>;
export type BulkAcknowledgeMessagesBody = z.infer<typeof bulkAcknowledgeMessagesBodySchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type TopicMessagesQuery = z.infer<typeof topicMessagesQuerySchema>;
export type PriorityName = z.infer<typeof priorityNameSchema>;
export type DashboardRange = z.infer<typeof dashboardRangeSchema>;
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
export type TopicBreakdownItem = z.infer<typeof topicBreakdownItemSchema>;
export type PriorityBreakdownItem = z.infer<typeof priorityBreakdownItemSchema>;
export type TagBreakdownItem = z.infer<typeof tagBreakdownItemSchema>;
export type TimelineBucket = z.infer<typeof timelineBucketSchema>;
export type DashboardStats = z.infer<typeof dashboardStatsSchema>;
