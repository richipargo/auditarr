import { ref, computed } from 'vue';
import {
  acknowledgeMessage,
  acknowledgeMessages,
  deleteMessage,
  deleteMessages,
  fetchMessages,
  fetchTags,
  fetchTopics,
  type MessageFilters,
  type MessageResponse,
} from '~/utils/api';

/**
 * Composable for managing paginated messages state and fetching
 */
export function useMessages(defaultLimit = 50) {
  const messages = ref<MessageResponse[]>([]);
  const topics = ref<string[]>([]);
  const tags = ref<string[]>([]);
  const total = ref(0);
  const limit = ref(defaultLimit);
  const offset = ref(0);
  const highPriorityCount = ref(0);
  const recentCount = ref(0);
  const loading = ref(false);
  const error = ref<Error | null>(null);

  let latestRequestId = 0;

  const topicCount = computed(() => topics.value.length);

  /**
   * Load messages with optional filters and pagination
   */
  async function loadMessages(filters: Partial<MessageFilters> = {}) {
    const requestId = ++latestRequestId;
    loading.value = true;
    error.value = null;

    const requestedLimit = filters.limit ?? limit.value;
    const requestedOffset = filters.offset ?? offset.value;

    try {
      const page = await fetchMessages({
        ...filters,
        limit: requestedLimit,
        offset: requestedOffset,
      });

      if (requestId !== latestRequestId) return;

      messages.value = page.messages;
      total.value = page.total;
      limit.value = page.limit;
      offset.value = page.offset;
      highPriorityCount.value = page.highPriorityCount;
      recentCount.value = page.recentCount;
    }
    catch (e) {
      if (requestId !== latestRequestId) return;

      error.value = e instanceof Error ? e : new Error('Failed to fetch messages');
      console.error('Error fetching messages:', e);
      messages.value = [];
      total.value = 0;
      highPriorityCount.value = 0;
      recentCount.value = 0;
    }
    finally {
      if (requestId === latestRequestId) {
        loading.value = false;
      }
    }
  }

  /**
   * Load all available topics
   */
  async function loadTopics() {
    try {
      topics.value = await fetchTopics();
    }
    catch (e) {
      console.error('Error fetching topics:', e);
      topics.value = [];
    }
  }

  /**
   * Load all available tags
   */
  async function loadTags() {
    try {
      tags.value = await fetchTags();
    }
    catch (e) {
      console.error('Error fetching tags:', e);
      tags.value = [];
    }
  }

  /**
   * Refresh messages, topics, and tags
   */
  async function refresh(filters: Partial<MessageFilters> = {}) {
    await Promise.all([
      loadTopics(),
      loadTags(),
      loadMessages(filters),
    ]);
  }

  /**
   * Acknowledge or unacknowledge a single message and refresh state
   */
  async function acknowledgeSingle(
    id: string,
    acknowledged: boolean,
    filters: Partial<MessageFilters> = {},
  ): Promise<MessageResponse> {
    const updated = await acknowledgeMessage(id, acknowledged);
    await refresh(filters);
    return updated;
  }

  /**
   * Bulk acknowledge or unacknowledge messages and refresh state
   */
  async function acknowledgeBulk(
    options: { acknowledged?: boolean; ids?: Array<string | number>; topic?: string; minPriority?: number; all?: boolean },
    filters: Partial<MessageFilters> = {},
  ): Promise<number> {
    const result = await acknowledgeMessages(options);
    await refresh(filters);
    return result.updatedCount;
  }

  /**
   * Delete a single message and refresh state
   */
  async function removeMessage(id: string, filters: Partial<MessageFilters> = {}) {
    await deleteMessage(id);
    await refresh(filters);
  }

  /**
   * Bulk delete messages and refresh state
   */
  async function clearMessages(
    options: { topic?: string; olderThanDays?: number; all?: boolean; ids?: Array<string | number> },
    filters: Partial<MessageFilters> = {},
  ): Promise<number> {
    const result = await deleteMessages(options);
    await refresh(filters);
    return result.deletedCount;
  }

  return {
    // State
    messages,
    topics,
    tags,
    total,
    limit,
    offset,
    loading,
    error,

    // Stats
    highPriorityCount,
    recentCount,
    topicCount,

    // Methods
    loadMessages,
    loadTopics,
    loadTags,
    refresh,
    acknowledgeSingle,
    acknowledgeBulk,
    removeMessage,
    clearMessages,
  };
}

/**
 * Composable for managing a single message modal
 */
export function useMessageModal() {
  const isOpen = ref(false);
  const selectedMessage = ref<MessageResponse | null>(null);

  function open(message: MessageResponse) {
    selectedMessage.value = message;
    isOpen.value = true;
  }

  function close() {
    isOpen.value = false;
    selectedMessage.value = null;
  }

  return {
    isOpen,
    selectedMessage,
    open,
    close,
  };
}
