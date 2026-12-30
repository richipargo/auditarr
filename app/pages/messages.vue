<template>
  <UContainer class="py-8">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="text-xl font-semibold text-highlighted tracking-tight">
          Messages
        </h1>
        <p class="text-sm text-muted mt-0.5">
          {{ total }} total across {{ topics.length }} {{ topics.length === 1 ? 'topic' : 'topics' }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          :color="liveEnabled ? 'success' : 'neutral'"
          :variant="liveEnabled ? 'soft' : 'outline'"
          size="sm"
          :icon="liveEnabled ? 'i-heroicons-signal' : 'i-heroicons-pause'"
          @click="toggleLive"
        >
          {{ liveEnabled ? 'Live' : 'Paused' }}
        </UButton>

        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-heroicons-arrow-path"
          :loading="loading"
          @click="manualRefresh"
        >
          Refresh
        </UButton>

        <UDropdownMenu :items="exportItems">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-heroicons-arrow-down-tray"
            trailing-icon="i-heroicons-chevron-down"
          >
            Export
          </UButton>
        </UDropdownMenu>
      </div>
    </div>

    <!-- Filters -->
    <div class="rounded-lg border border-default bg-elevated/40 p-4 mb-5">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <UFormField label="Topic" size="sm">
          <USelect
            v-model="filters.topic"
            :items="topicOptions"
            placeholder="All Topics"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Priority" size="sm">
          <USelect
            v-model="filters.priority"
            :items="priorityOptions"
            placeholder="All Priorities"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Tag" size="sm">
          <USelect
            v-model="filters.tag"
            :items="tagOptions"
            placeholder="All Tags"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Search" size="sm">
          <UInput
            v-model="filters.search"
            icon="i-heroicons-magnifying-glass"
            placeholder="Search messages..."
            class="w-full"
          >
            <template v-if="filters.search" #trailing>
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-heroicons-x-mark"
                aria-label="Clear search"
                @click="filters.search = ''"
              />
            </template>
          </UInput>
        </UFormField>

        <UFormField label="From" size="sm">
          <UInput
            v-model="filters.startDate"
            type="date"
            icon="i-heroicons-calendar"
            class="w-full"
          />
        </UFormField>

        <UFormField label="To" size="sm">
          <UInput
            v-model="filters.endDate"
            type="date"
            icon="i-heroicons-calendar"
            class="w-full"
          />
        </UFormField>
      </div>

      <div
        v-if="selectedTopic || hasActiveFilters"
        class="flex flex-wrap items-center justify-end gap-2 mt-3 pt-3 border-t border-default/60"
      >
        <template v-if="selectedTopic">
          <template v-if="confirmingClearTopic">
            <span class="text-xs text-muted">Clear all "{{ selectedTopic }}" messages?</span>
            <UButton
              variant="ghost"
              color="neutral"
              size="xs"
              @click="confirmingClearTopic = false"
            >
              Cancel
            </UButton>
            <UButton
              variant="solid"
              color="error"
              size="xs"
              icon="i-heroicons-trash"
              @click="handleClearTopic"
            >
              Confirm clear
            </UButton>
          </template>
          <UButton
            v-else
            variant="ghost"
            color="error"
            size="xs"
            icon="i-heroicons-trash"
            @click="confirmingClearTopic = true"
          >
            Clear topic
          </UButton>
        </template>

        <UButton
          v-if="hasActiveFilters"
          variant="ghost"
          color="neutral"
          size="xs"
          icon="i-heroicons-x-mark"
          @click="clearFilters"
        >
          Clear filters
        </UButton>
      </div>
    </div>

    <!-- Stats — SQL-aggregated totals matching active filters -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      <div class="rounded-lg border border-default bg-default px-4 py-3 flex items-center gap-3">
        <UIcon name="i-heroicons-inbox" class="w-5 h-5 text-primary flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-lg font-semibold text-highlighted leading-tight">{{ total }}</p>
          <p class="text-xs text-muted">messages</p>
        </div>
      </div>
      <div class="rounded-lg border border-default bg-default px-4 py-3 flex items-center gap-3">
        <UIcon name="i-heroicons-rectangle-stack" class="w-5 h-5 text-info flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-lg font-semibold text-highlighted leading-tight">{{ topics.length }}</p>
          <p class="text-xs text-muted">topics</p>
        </div>
      </div>
      <div class="rounded-lg border border-default bg-default px-4 py-3 flex items-center gap-3">
        <UIcon name="i-heroicons-exclamation-triangle" class="w-5 h-5 text-warning flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-lg font-semibold text-highlighted leading-tight">{{ highPriorityCount }}</p>
          <p class="text-xs text-muted">high priority</p>
        </div>
      </div>
      <div class="rounded-lg border border-default bg-default px-4 py-3 flex items-center gap-3">
        <UIcon name="i-heroicons-clock" class="w-5 h-5 text-success flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-lg font-semibold text-highlighted leading-tight">{{ recentCount }}</p>
          <p class="text-xs text-muted">in last 24h</p>
        </div>
      </div>
    </div>

    <!-- Content -->
    <div class="min-h-[400px]">
      <!-- Error -->
      <UAlert
        v-if="error"
        color="error"
        variant="soft"
        icon="i-heroicons-exclamation-circle"
        title="Failed to load messages"
        :description="error.message"
        class="mb-4"
      >
        <template #actions>
          <UButton
            color="error"
            variant="outline"
            size="xs"
            @click="retryLoad"
          >
            Retry
          </UButton>
        </template>
      </UAlert>

      <!-- Initial loading skeleton -->
      <UCard v-else-if="loading && messages.length === 0" :ui="{ body: 'p-0 sm:p-0' }">
        <div class="divide-y divide-default">
          <div
            v-for="row in 5"
            :key="row"
            class="flex items-center gap-4 px-4 py-4"
          >
            <USkeleton class="h-3 w-3 rounded-full flex-shrink-0" />
            <USkeleton class="h-5 w-24 rounded-md flex-shrink-0" />
            <div class="flex-1 space-y-2 min-w-0">
              <USkeleton class="h-4 w-2/3" />
              <USkeleton class="h-3 w-1/2" />
            </div>
            <USkeleton class="h-4 w-16 hidden sm:block flex-shrink-0" />
          </div>
        </div>
      </UCard>

      <!-- Empty -->
      <div v-else-if="messages.length === 0" class="rounded-lg border border-dashed border-default flex flex-col items-center justify-center py-16 px-4 text-center">
        <UIcon name="i-heroicons-inbox" class="w-10 h-10 text-dimmed mb-3" />
        <p class="font-medium text-default">No messages found</p>
        <p v-if="!hasActiveFilters" class="text-sm text-muted mt-1 max-w-sm">
          Incoming notifications sent to <code class="font-mono text-default bg-elevated px-1 rounded">/api/{topic}</code>
          or <code class="font-mono text-default bg-elevated px-1 rounded">/api/webhooks/{source}</code> will appear here.
        </p>
        <UButton
          v-if="hasActiveFilters"
          variant="ghost"
          color="neutral"
          size="sm"
          class="mt-3"
          @click="clearFilters"
        >
          Clear filters
        </UButton>
      </div>

      <!-- Messages -->
      <template v-else>
        <MessageTable
          :messages="messages"
          :loading="loading"
          @select="openMessageModal"
        />

        <!-- Pagination -->
        <div
          v-if="total > limit"
          class="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 text-sm text-muted"
        >
          <span>
            Showing {{ rangeStart }}–{{ rangeEnd }} of {{ total }}
          </span>
          <UPagination
            :page="currentPage"
            :items-per-page="limit"
            :total="total"
            @update:page="goToPage"
          />
        </div>
      </template>
    </div>

    <!-- Modal -->
    <MessageModal
      v-if="selectedMessage"
      v-model="isModalOpen"
      :message="selectedMessage"
      @delete="handleDeleteMessage"
    />
  </UContainer>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { buildExportUrl, type MessageFilters } from '~/utils/api';

useSeoMeta({
  title: 'Messages — AuditArr',
});

const route = useRoute();
const router = useRouter();
const toast = useToast();

const {
  messages,
  topics,
  tags,
  total,
  limit,
  offset,
  loading,
  error,
  highPriorityCount,
  recentCount,
  loadMessages,
  loadTopics,
  loadTags,
  refresh,
  removeMessage,
  clearMessages,
} = useMessages();
const { isOpen: isModalOpen, selectedMessage, open: openMessageModal, close: closeMessageModal } = useMessageModal();

function queryString(key: string): string {
  const val = route.query[key];
  return typeof val === 'string' ? val : '';
}

function initialPriorityFilter(): string {
  if (queryString('minPriority') === '4') return '4+';
  const p = queryString('priority');
  if (['1', '2', '3', '4', '5'].includes(p)) return p;
  return 'all';
}

const filters = ref({
  topic: queryString('topic') || 'all',
  priority: initialPriorityFilter(),
  tag: queryString('tag') || 'all',
  search: queryString('search'),
  startDate: queryString('startDate'),
  endDate: queryString('endDate'),
});

const initialPage = Math.max(1, Number.parseInt(queryString('page') || '1', 10) || 1);
offset.value = (initialPage - 1) * limit.value;

const liveEnabled = ref(true);
const confirmingClearTopic = ref(false);

const priorityOptions = [
  { label: 'All Priorities', value: 'all' },
  { label: 'High & Urgent (4+)', value: '4+' },
  { label: 'Urgent (5)', value: '5' },
  { label: 'High (4)', value: '4' },
  { label: 'Default (3)', value: '3' },
  { label: 'Low (2)', value: '2' },
  { label: 'Min (1)', value: '1' },
];

const topicOptions = computed(() => [
  { label: 'All Topics', value: 'all' },
  ...topics.value.map(topic => ({ label: topic, value: topic })),
]);

const tagOptions = computed(() => [
  { label: 'All Tags', value: 'all' },
  ...tags.value.map(tag => ({ label: tag, value: tag })),
]);

const selectedTopic = computed(() => (
  filters.value.topic && filters.value.topic !== 'all' ? filters.value.topic : ''
));

const hasActiveFilters = computed(() => Boolean(
  selectedTopic.value
  || filters.value.priority !== 'all'
  || filters.value.tag !== 'all'
  || filters.value.search
  || filters.value.startDate
  || filters.value.endDate,
));

const currentPage = computed(() => Math.floor(offset.value / limit.value) + 1);
const rangeStart = computed(() => (total.value === 0 ? 0 : offset.value + 1));
const rangeEnd = computed(() => Math.min(offset.value + messages.value.length, total.value));

const getFilterParams = (targetOffset = offset.value): Partial<MessageFilters> => {
  const params: Partial<MessageFilters> = {
    limit: limit.value,
    offset: targetOffset,
  };
  if (selectedTopic.value) params.topic = selectedTopic.value;
  if (filters.value.tag && filters.value.tag !== 'all') params.tag = filters.value.tag;
  if (filters.value.priority === '4+') {
    params.minPriority = 4;
  }
  else if (filters.value.priority !== 'all') {
    params.priority = Number(filters.value.priority);
  }
  if (filters.value.search.trim()) params.search = filters.value.search.trim();
  if (filters.value.startDate) params.startDate = filters.value.startDate;
  if (filters.value.endDate) params.endDate = filters.value.endDate;
  return params;
};

const syncUrlQuery = (targetOffset = offset.value) => {
  const query: Record<string, string> = {};
  if (selectedTopic.value) query.topic = selectedTopic.value;
  if (filters.value.tag && filters.value.tag !== 'all') query.tag = filters.value.tag;
  if (filters.value.priority === '4+') {
    query.minPriority = '4';
  }
  else if (filters.value.priority !== 'all') {
    query.priority = filters.value.priority;
  }
  if (filters.value.search.trim()) query.search = filters.value.search.trim();
  if (filters.value.startDate) query.startDate = filters.value.startDate;
  if (filters.value.endDate) query.endDate = filters.value.endDate;
  const page = Math.floor(targetOffset / limit.value) + 1;
  if (page > 1) query.page = String(page);
  void router.replace({ query });
};

const exportItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Export JSON',
      icon: 'i-heroicons-code-bracket',
      to: buildExportUrl('json', getFilterParams()),
      external: true,
      target: '_blank',
    },
    {
      label: 'Export CSV',
      icon: 'i-heroicons-table-cells',
      to: buildExportUrl('csv', getFilterParams()),
      external: true,
      target: '_blank',
    },
  ],
]);

const clearFilters = () => {
  confirmingClearTopic.value = false;
  filters.value = {
    topic: 'all',
    priority: 'all',
    tag: 'all',
    search: '',
    startDate: '',
    endDate: '',
  };
};

const goToPage = (page: number) => {
  const nextOffset = Math.max(0, (page - 1) * limit.value);
  offset.value = nextOffset;
  syncUrlQuery(nextOffset);
  loadMessages(getFilterParams(nextOffset));
};

const retryLoad = () => {
  loadMessages(getFilterParams());
};

const manualRefresh = () => {
  refresh(getFilterParams());
};

const handleDeleteMessage = async (id: string) => {
  try {
    await removeMessage(id, getFilterParams());
    closeMessageModal();
    toast.add({ title: 'Message deleted', color: 'success' });
  }
  catch (e) {
    toast.add({
      title: 'Failed to delete message',
      description: e instanceof Error ? e.message : 'Request failed',
      color: 'error',
    });
  }
};

const handleClearTopic = async () => {
  if (!selectedTopic.value) return;
  const topicToClear = selectedTopic.value;
  confirmingClearTopic.value = false;
  try {
    offset.value = 0;
    const count = await clearMessages({ topic: topicToClear }, getFilterParams(0));
    toast.add({
      title: `Cleared ${count} ${count === 1 ? 'message' : 'messages'} from ${topicToClear}`,
      color: 'success',
    });
  }
  catch (e) {
    toast.add({
      title: `Failed to clear ${topicToClear}`,
      description: e instanceof Error ? e.message : 'Request failed',
      color: 'error',
    });
  }
};

// Live SSE stream management
let eventSource: EventSource | null = null;
let liveRefreshTimer: ReturnType<typeof setTimeout> | undefined;

const scheduleLiveRefresh = () => {
  if (liveRefreshTimer) {
    clearTimeout(liveRefreshTimer);
  }
  liveRefreshTimer = setTimeout(() => {
    liveRefreshTimer = undefined;
    refresh(getFilterParams());
  }, 250);
};

const disconnectStream = () => {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
};

const connectStream = () => {
  disconnectStream();
  if (!liveEnabled.value || typeof EventSource === 'undefined') return;
  eventSource = new EventSource('/api/stream');
  eventSource.addEventListener('message', scheduleLiveRefresh);
  eventSource.addEventListener('deleted', scheduleLiveRefresh);
};

const toggleLive = () => {
  liveEnabled.value = !liveEnabled.value;
  if (liveEnabled.value) {
    connectStream();
  }
  else {
    disconnectStream();
  }
};

let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => [filters.value.topic, filters.value.priority, filters.value.tag, filters.value.startDate, filters.value.endDate],
  () => {
    confirmingClearTopic.value = false;
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = undefined;
    }
    offset.value = 0;
    syncUrlQuery(0);
    loadMessages(getFilterParams(0));
  },
);

watch(
  () => filters.value.search,
  () => {
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
    }
    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = undefined;
      offset.value = 0;
      syncUrlQuery(0);
      loadMessages(getFilterParams(0));
    }, 300);
  },
);

onMounted(() => {
  loadTopics();
  loadTags();
  loadMessages(getFilterParams(offset.value));
  connectStream();
});

onUnmounted(() => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  if (liveRefreshTimer) clearTimeout(liveRefreshTimer);
  disconnectStream();
});
</script>
