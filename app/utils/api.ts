import {
  messageResponseSchema,
  messagesArraySchema,
  messagesPageSchema,
  topicsArraySchema,
  type Action,
  type MessageFilters,
  type MessageResponse,
  type MessagesPage,
  type RichMetadata,
} from '../../server/schemas/message';

export type { Action, MessageFilters, MessageResponse, MessagesPage, RichMetadata };

/**
 * Fetch all topics with type validation
 */
export async function fetchTopics(): Promise<string[]> {
  const response = await $fetch('/api/topics');
  return topicsArraySchema.parse(response);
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

  const response = await $fetch(`/api/${topic}`, { query });
  return messagesArraySchema.parse(response);
}

/**
 * Fetch filtered, paginated messages with type validation
 */
export async function fetchMessages(filters: Partial<MessageFilters> = {}): Promise<MessagesPage> {
  const query: Record<string, string | number> = {};

  if (filters.topic) query.topic = filters.topic;
  if (filters.search) query.search = filters.search;
  if (filters.startDate) query.startDate = filters.startDate;
  if (filters.endDate) query.endDate = filters.endDate;
  if (filters.limit !== undefined) query.limit = filters.limit;
  if (filters.offset !== undefined) query.offset = filters.offset;

  const response = await $fetch('/api/messages', { query });
  return messagesPageSchema.parse(response);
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
    headers,
  });
  return messageResponseSchema.parse(response);
}
