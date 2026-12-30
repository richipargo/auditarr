import { z } from 'zod';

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

  attach: z.url().optional(),
  filename: z.string().optional(),
  line: z.string().optional(),
  timestamp: z.string().optional(),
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

// Topics array
export const topicsArraySchema = z.array(z.string());

// Message filters schema (query parameters)
export const messageFiltersSchema = z.object({
  topic: z.string().optional(),
  search: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// Topic messages query parameters
export const topicMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

// Priority name mapping
export const priorityNameSchema = z.enum(['min', 'low', 'default', 'high', 'urgent', 'max']);

// Export types inferred from schemas
export type Action = z.infer<typeof actionSchema>;
export type RichMetadata = z.infer<typeof richMetadataSchema>;
export type MessageMetadata = z.infer<typeof messageMetadataSchema>;
export type MessageResponse = z.infer<typeof messageResponseSchema>;
export type MessagesPage = z.infer<typeof messagesPageSchema>;
export type MessageFilters = z.infer<typeof messageFiltersSchema>;
export type TopicMessagesQuery = z.infer<typeof topicMessagesQuerySchema>;
export type PriorityName = z.infer<typeof priorityNameSchema>;
