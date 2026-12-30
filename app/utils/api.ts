import {
  dashboardStatsSchema,
  messageResponseSchema,
  messagesArraySchema,
  messagesPageSchema,
  tagsArraySchema,
  topicsArraySchema,
  type Action,
  type DashboardQuery,
  type DashboardRange,
  type DashboardStats,
  type DeleteMessagesQuery,
  type ExportQuery,
  type HealthResponse,
  type MessageFilters,
  type MessageResponse,
  type MessagesPage,
  type PriorityBreakdownItem,
  type RichMetadata,
  type TagBreakdownItem,
  type TimelineBucket,
  type TopicBreakdownItem,
} from '../../server/schemas/message';

export type {
  Action,
  DashboardQuery,
  DashboardRange,
  DashboardStats,
  DeleteMessagesQuery,
  ExportQuery,
  HealthResponse,
  MessageFilters,
  MessageResponse,
  MessagesPage,
  PriorityBreakdownItem,
  RichMetadata,
  TagBreakdownItem,
  TimelineBucket,
  TopicBreakdownItem,
};

const API_TOKEN_STORAGE_KEY = 'auditarr_api_token';
let cachedApiToken: string | null = null;

export function getStoredApiToken(): string {
  if (cachedApiToken !== null) {
    return cachedApiToken;
  }
  if (typeof window === 'undefined') {
    return '';
  }
  try {
    const stored = window.localStorage?.getItem(API_TOKEN_STORAGE_KEY) ?? '';
    cachedApiToken = stored.trim();
    return cachedApiToken;
  }
  catch {
    cachedApiToken = '';
    return '';
  }
}

export function setStoredApiToken(token: string): void {
  const normalized = token.trim();
  cachedApiToken = normalized;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (normalized) {
      window.localStorage?.setItem(API_TOKEN_STORAGE_KEY, normalized);
    }
    else {
      window.localStorage?.removeItem(API_TOKEN_STORAGE_KEY);
    }
  }
  catch {
    // Ignore storage errors (private browsing / disabled storage)
  }
}

export function clearStoredApiToken(): void {
  setStoredApiToken('');
}

export function getAuthHeaders(): Record<string, string> {
  const token = getStoredApiToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function isUnauthorizedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const candidate = err as {
    statusCode?: number;
    status?: number;
    response?: { status?: number };
    message?: string;
  };
  if (candidate.statusCode === 401 || candidate.status === 401 || candidate.response?.status === 401) {
    return true;
  }
  if (typeof candidate.message === 'string') {
    return /\b401\b/.test(candidate.message) || /unauthorized/i.test(candidate.message);
  }
  return false;
}

function buildFilterQuery(filters: Partial<MessageFilters> = {}): Record<string, string | number> {
  const query: Record<string, string | number> = {};

  if (filters.topic) query.topic = filters.topic;
  if (filters.search) query.search = filters.search;
  if (filters.tag) query.tag = filters.tag;
  if (filters.priority !== undefined) query.priority = filters.priority;
  if (filters.minPriority !== undefined) query.minPriority = filters.minPriority;
  if (filters.startDate) query.startDate = filters.startDate;
  if (filters.endDate) query.endDate = filters.endDate;
  if (filters.acknowledged !== undefined) query.acknowledged = String(filters.acknowledged);
  if (filters.limit !== undefined) query.limit = filters.limit;
  if (filters.offset !== undefined) query.offset = filters.offset;

  return query;
}

/**
 * Fetch all topics with type validation
 */
export async function fetchTopics(): Promise<string[]> {
  const response = await $fetch('/api/topics', { headers: getAuthHeaders() });
  return topicsArraySchema.parse(response);
}

/**
 * Fetch all distinct tags with type validation
 */
export async function fetchTags(): Promise<string[]> {
  const response = await $fetch('/api/tags', { headers: getAuthHeaders() });
  return tagsArraySchema.parse(response);
}

/**
 * Fetch messages for a specific topic with type validation
 */
export async function fetchMessagesByTopic(
  topic: string,
  options: { limit?: number; offset?: number } = {},
): Promise<MessageResponse[]> {
  const query: Record<string, string | number> = {};
  if (options.limit !== undefined) query.limit = options.limit;
  if (options.offset !== undefined) query.offset = options.offset;

  const response = await $fetch(`/api/${topic}`, { query, headers: getAuthHeaders() });
  return messagesArraySchema.parse(response);
}

/**
 * Fetch aggregated dashboard statistics for a given range
 */
export async function fetchDashboardStats(range: DashboardRange = '7d'): Promise<DashboardStats> {
  const response = await $fetch('/api/stats', {
    query: { range },
    headers: getAuthHeaders(),
  });
  return dashboardStatsSchema.parse(response);
}

/**
 * Fetch filtered, paginated messages with type validation
 */
export async function fetchMessages(filters: Partial<MessageFilters> = {}): Promise<MessagesPage> {
  const response = await $fetch('/api/messages', {
    query: buildFilterQuery(filters),
    headers: getAuthHeaders(),
  });
  return messagesPageSchema.parse(response);
}

/**
 * Acknowledge or unacknowledge a single message by id
 */
export async function acknowledgeMessage(id: string, acknowledged = true): Promise<MessageResponse> {
  const response = await $fetch(`/api/messages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { acknowledged },
    headers: getAuthHeaders(),
  });
  return messageResponseSchema.parse(response);
}

/**
 * Bulk acknowledge or unacknowledge messages by ids, topic, minPriority, or all
 */
export async function acknowledgeMessages(options: {
  acknowledged?: boolean;
  ids?: Array<string | number>;
  topic?: string;
  minPriority?: number;
  all?: boolean;
}): Promise<{ updatedCount: number }> {
  return await $fetch<{ updatedCount: number }>('/api/messages', {
    method: 'PATCH',
    body: {
      acknowledged: options.acknowledged ?? true,
      ...(options.ids?.length ? { ids: options.ids } : {}),
      ...(options.topic ? { topic: options.topic } : {}),
      ...(options.minPriority !== undefined ? { minPriority: options.minPriority } : {}),
      ...(options.all ? { all: true } : {}),
    },
    headers: getAuthHeaders(),
  });
}

/**
 * Delete a single message by id
 */
export async function deleteMessage(id: string): Promise<{ deleted: boolean; id: string }> {
  return await $fetch<{ deleted: boolean; id: string }>(`/api/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
}

/**
 * Bulk delete messages by topic, olderThanDays, ids, or all=true
 */
export async function deleteMessages(options: {
  topic?: string;
  olderThanDays?: number;
  all?: boolean;
  ids?: Array<string | number>;
}): Promise<{ deletedCount: number }> {
  const query: Record<string, string | number> = {};
  if (options.topic) query.topic = options.topic;
  if (options.olderThanDays !== undefined) query.olderThanDays = options.olderThanDays;
  if (options.all) query.all = 'true';

  const body = options.ids?.length ? { ids: options.ids } : undefined;

  return await $fetch<{ deletedCount: number }>('/api/messages', {
    method: 'DELETE',
    query,
    body,
    headers: getAuthHeaders(),
  });
}

/**
 * Build a downloadable export URL for the active filters
 */
export function buildExportUrl(
  format: 'json' | 'csv',
  filters: Partial<MessageFilters> = {},
): string {
  const params = new URLSearchParams();
  params.set('format', format);

  const filterQuery = buildFilterQuery({ ...filters, limit: undefined, offset: undefined });
  for (const [key, value] of Object.entries(filterQuery)) {
    params.set(key, String(value));
  }

  const token = getStoredApiToken();
  if (token) {
    params.set('auth', token);
  }

  return `/api/export?${params.toString()}`;
}

/**
 * Build an SSE live stream URL with optional topic and auth token
 */
export function buildStreamUrl(topic?: string): string {
  const params = new URLSearchParams();
  if (topic && topic !== 'all') {
    params.set('topic', topic);
  }
  const token = getStoredApiToken();
  if (token) {
    params.set('auth', token);
  }
  const qs = params.toString();
  return qs ? `/api/stream?${qs}` : '/api/stream';
}

/**
 * Post a message to a topic with type validation
 */
export async function postMessage(
  topic: string,
  message: string,
  headers: Record<string, string> = {},
): Promise<MessageResponse> {
  const response = await $fetch<MessageResponse>(`/api/${topic}`, {
    method: 'POST' as const,
    body: message,
    headers: {
      ...getAuthHeaders(),
      ...headers,
    },
  });
  return messageResponseSchema.parse(response);
}
