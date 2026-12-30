<template>
  <UContainer class="py-5 sm:py-8">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6">
      <div>
        <h1 class="text-xl font-semibold text-highlighted tracking-tight">
          Messages
        </h1>
        <p class="text-sm text-muted mt-0.5">
          {{ total }} total across {{ topics.length }} {{ topics.length === 1 ? 'topic' : 'topics' }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <UButton
          :color="liveButtonColor"
          :variant="liveEnabled ? 'soft' : 'outline'"
          size="sm"
          :icon="liveButtonIcon"
          :title="liveButtonTitle"
          @click="toggleLive"
        >
          <span class="inline-flex items-center gap-1.5">
            <span
              v-if="sseState === 'connected'"
              class="w-1.5 h-1.5 rounded-full bg-success animate-pulse"
            />
            {{ liveButtonLabel }}
          </span>
        </UButton>

        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-heroicons-arrow-path"
          :loading="loading"
          title="Refresh (shortcut: r)"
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
    <div class="rounded-lg border border-default bg-elevated/40 p-3 sm:p-4 mb-5">
      <div class="grid grid-cols-2 lg:grid-cols-6 gap-2.5 sm:gap-3">
        <UFormField label="Topic" size="sm" class="col-span-1">
          <USelect
            v-model="filters.topic"
            :items="topicOptions"
            placeholder="All Topics"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Priority" size="sm" class="col-span-1">
          <USelect
            v-model="filters.priority"
            :items="priorityOptions"
            placeholder="All Priorities"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Tag" size="sm" class="col-span-2 lg:col-span-1">
          <USelect
            v-model="filters.tag"
            :items="tagOptions"
            placeholder="All Tags"
            class="w-full"
          />
        </UFormField>

        <div ref="searchFieldRef" class="col-span-2 lg:col-span-1 order-first lg:order-none">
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
        </div>

        <UFormField label="From" size="sm" class="col-span-1">
          <UInput
            v-model="filters.startDate"
            type="date"
            icon="i-heroicons-calendar"
            class="w-full"
          />
        </UFormField>

        <UFormField label="To" size="sm" class="col-span-1">
          <UInput
            v-model="filters.endDate"
            type="date"
            icon="i-heroicons-calendar"
            class="w-full"
          />
        </UFormField>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-default/60">
        <!-- Quick date presets -->
        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date range presets">
          <span class="text-xs text-muted mr-1">Range:</span>
          <UButton
            v-for="preset in datePresets"
            :key="preset.id"
            :color="activeDatePreset === preset.id ? 'primary' : 'neutral'"
            :variant="activeDatePreset === preset.id ? 'soft' : 'ghost'"
            size="xs"
            @click="applyDatePreset(preset.id)"
          >
            {{ preset.label }}
          </UButton>
          <span class="hidden md:inline-flex items-center gap-1 text-xs text-dimmed ml-2">
            <kbd class="font-mono bg-default border border-default rounded px-1">/</kbd> search
            <kbd class="font-mono bg-default border border-default rounded px-1 ml-1">r</kbd> refresh
          </span>
        </div>

        <div v-if="selectedTopic || hasActiveFilters" class="flex flex-wrap items-center gap-2 ml-auto">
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
    </div>

    <!-- Stats — clickable SQL-aggregated totals matching active filters -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-5">
      <button
        type="button"
        class="rounded-lg border border-default bg-default px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3 text-left transition-colors hover:bg-elevated/50 cursor-pointer"
        :title="hasActiveFilters ? 'Clear all filters' : 'Total messages'"
        @click="hasActiveFilters && clearFilters()"
      >
        <UIcon name="i-heroicons-inbox" class="w-5 h-5 text-primary flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-base sm:text-lg font-semibold text-highlighted leading-tight">{{ total }}</p>
          <p class="text-xs text-muted">messages</p>
        </div>
      </button>

      <button
        type="button"
        class="rounded-lg border border-default bg-default px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3 text-left transition-colors hover:bg-elevated/50 cursor-pointer"
        :class="{ 'ring-1 ring-info': Boolean(selectedTopic) }"
        :title="selectedTopic ? 'Clear topic filter' : 'Total topics'"
        @click="selectedTopic && (filters.topic = 'all')"
      >
        <UIcon name="i-heroicons-rectangle-stack" class="w-5 h-5 text-info flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-base sm:text-lg font-semibold text-highlighted leading-tight">{{ topics.length }}</p>
          <p class="text-xs text-muted">topics</p>
        </div>
      </button>

      <button
        type="button"
        class="rounded-lg border border-default bg-default px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3 text-left transition-colors hover:bg-elevated/50 cursor-pointer"
        :class="{ 'ring-1 ring-warning': filters.priority === '4+' }"
        title="Toggle High & Urgent (4+) filter"
        @click="toggleHighPriorityFilter"
      >
        <UIcon name="i-heroicons-exclamation-triangle" class="w-5 h-5 text-warning flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-base sm:text-lg font-semibold text-highlighted leading-tight">{{ highPriorityCount }}</p>
          <p class="text-xs text-muted">high priority</p>
        </div>
      </button>

      <button
        type="button"
        class="rounded-lg border border-default bg-default px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3 text-left transition-colors hover:bg-elevated/50 cursor-pointer"
        :class="{ 'ring-1 ring-success': activeDatePreset === '24h' }"
        title="Toggle last 24h filter"
        @click="toggleLast24hFilter"
      >
        <UIcon name="i-heroicons-clock" class="w-5 h-5 text-success flex-shrink-0" />
        <div class="min-w-0">
          <p class="text-base sm:text-lg font-semibold text-highlighted leading-tight">{{ recentCount }}</p>
          <p class="text-xs text-muted">in last 24h</p>
        </div>
      </button>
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
          <div class="flex items-center gap-2">
            <UButton
              v-if="isAuthError"
              color="primary"
              variant="solid"
              size="xs"
              icon="i-heroicons-key"
              @click="openAuthModal"
            >
              Enter API Token
            </UButton>
            <UButton
              color="error"
              variant="outline"
              size="xs"
              @click="retryLoad"
            >
              Retry
            </UButton>
          </div>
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
            <USkeleton class="h-4 w-4 rounded flex-shrink-0" />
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
        <!-- Bulk selection bar -->
        <div
          v-if="selectedIds.length > 0"
          class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 px-4 py-2.5 mb-3"
        >
          <span class="text-sm font-medium text-highlighted">
            {{ selectedIds.length }} selected
          </span>

          <div class="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
            <template v-if="confirmingBulkDelete">
              <span class="text-xs text-muted">Delete selected permanently?</span>
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                @click="confirmingBulkDelete = false"
              >
                Cancel
              </UButton>
              <UButton
                color="error"
                variant="solid"
                size="xs"
                icon="i-heroicons-trash"
                @click="handleBulkDelete"
              >
                Confirm delete
              </UButton>
            </template>
            <template v-else>
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                @click="clearSelection"
              >
                Clear selection
              </UButton>
              <UButton
                color="error"
                variant="soft"
                size="xs"
                icon="i-heroicons-trash"
                @click="confirmingBulkDelete = true"
              >
                Delete selected
              </UButton>
            </template>
          </div>
        </div>

        <MessageTable
          v-model:selected-ids="selectedIds"
          :messages="messages"
          :loading="loading"
          :selectable="true"
          :highlighted-ids="highlightedIds"
          :now-ms="nowMs"
          @select="openMessageModal"
          @filter-topic="filterByTopic"
          @filter-tag="filterByTag"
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
      :has-previous="hasPreviousMessage"
      :has-next="hasNextMessage"
      :position-label="modalPositionLabel"
      :now-ms="nowMs"
      @delete="handleDeleteMessage"
      @previous="openPreviousMessage"
      @next="openNextMessage"
      @filter-topic="handleModalFilterTopic"
      @filter-tag="handleModalFilterTag"
    />
  </UContainer>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  buildExportUrl,
  buildStreamUrl,
  isUnauthorizedError,
  type MessageFilters,
} from '~/utils/api';

useSeoMeta({
  title: 'Messages — AuditArr',
});

const route = useRoute();
const router = useRouter();
const toast = useToast();
const { token: apiToken, openAuthModal } = useApiToken();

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

function formatUtcDateDaysAgo(daysAgo: number): string {
  const date = new Date(Date.now() - daysAgo * 86400_000);
  return date.toISOString().slice(0, 10);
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
const sseState = ref<'connected' | 'connecting' | 'reconnecting' | 'paused'>('paused');
const confirmingClearTopic = ref(false);
const selectedIds = ref<string[]>([]);
const confirmingBulkDelete = ref(false);
const highlightedIds = ref<string[]>([]);
const nowMs = ref(Date.now());
const searchFieldRef = ref<HTMLElement | null>(null);

const datePresets = [
  { id: 'all', label: 'All' },
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
] as const;

type DatePresetId = (typeof datePresets)[number]['id'];

const activeDatePreset = computed<DatePresetId | null>(() => {
  if (!filters.value.startDate && !filters.value.endDate) return 'all';
  if (filters.value.endDate) return null;
  if (filters.value.startDate === formatUtcDateDaysAgo(1)) return '24h';
  if (filters.value.startDate === formatUtcDateDaysAgo(6)) return '7d';
  if (filters.value.startDate === formatUtcDateDaysAgo(29)) return '30d';
  return null;
});

const applyDatePreset = (preset: DatePresetId) => {
  if (preset === 'all') {
    filters.value.startDate = '';
    filters.value.endDate = '';
  }
  else if (preset === '24h') {
    filters.value.startDate = formatUtcDateDaysAgo(1);
    filters.value.endDate = '';
  }
  else if (preset === '7d') {
    filters.value.startDate = formatUtcDateDaysAgo(6);
    filters.value.endDate = '';
  }
  else if (preset === '30d') {
    filters.value.startDate = formatUtcDateDaysAgo(29);
    filters.value.endDate = '';
  }
};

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

const isAuthError = computed(() => Boolean(error.value && isUnauthorizedError(error.value)));

const currentPage = computed(() => Math.floor(offset.value / limit.value) + 1);
const rangeStart = computed(() => (total.value === 0 ? 0 : offset.value + 1));
const rangeEnd = computed(() => Math.min(offset.value + messages.value.length, total.value));

const liveButtonLabel = computed(() => {
  if (!liveEnabled.value || sseState.value === 'paused') return 'Paused';
  if (sseState.value === 'connected') return 'Live';
  if (sseState.value === 'reconnecting') return 'Reconnecting';
  return 'Connecting';
});

const liveButtonColor = computed<'success' | 'warning' | 'neutral'>(() => {
  if (!liveEnabled.value || sseState.value === 'paused') return 'neutral';
  if (sseState.value === 'connected') return 'success';
  return 'warning';
});

const liveButtonIcon = computed(() => {
  if (!liveEnabled.value || sseState.value === 'paused') return 'i-heroicons-pause';
  if (sseState.value === 'connected') return 'i-heroicons-signal';
  return 'i-heroicons-arrow-path';
});

const liveButtonTitle = computed(() => {
  if (!liveEnabled.value) return 'Resume live updates';
  if (sseState.value === 'connected') return 'Live stream connected — click to pause';
  if (sseState.value === 'reconnecting') return 'Live stream reconnecting — click to pause';
  return 'Connecting to live stream — click to pause';
});

// Modal prev/next navigation across currently loaded page
const selectedIndex = computed(() => {
  if (!selectedMessage.value) return -1;
  return messages.value.findIndex(m => m.id === selectedMessage.value?.id);
});

const hasPreviousMessage = computed(() => selectedIndex.value > 0);
const hasNextMessage = computed(() => selectedIndex.value >= 0 && selectedIndex.value < messages.value.length - 1);
const modalPositionLabel = computed(() => (
  selectedIndex.value >= 0 ? `${selectedIndex.value + 1} / ${messages.value.length}` : undefined
));

const openPreviousMessage = () => {
  if (!hasPreviousMessage.value) return;
  const prev = messages.value[selectedIndex.value - 1];
  if (prev) openMessageModal(prev);
};

const openNextMessage = () => {
  if (!hasNextMessage.value) return;
  const next = messages.value[selectedIndex.value + 1];
  if (next) openMessageModal(next);
};

const filterByTopic = (topic: string) => {
  filters.value.topic = topic;
};

const filterByTag = (tag: string) => {
  filters.value.tag = tag;
};

const handleModalFilterTopic = (topic: string) => {
  closeMessageModal();
  filterByTopic(topic);
};

const handleModalFilterTag = (tag: string) => {
  closeMessageModal();
  filterByTag(tag);
};

const toggleHighPriorityFilter = () => {
  filters.value.priority = filters.value.priority === '4+' ? 'all' : '4+';
};

const toggleLast24hFilter = () => {
  applyDatePreset(activeDatePreset.value === '24h' ? 'all' : '24h');
};

const clearSelection = () => {
  selectedIds.value = [];
  confirmingBulkDelete.value = false;
};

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
  clearSelection();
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
  clearSelection();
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
    selectedIds.value = selectedIds.value.filter(selectedId => selectedId !== id);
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

const handleBulkDelete = async () => {
  const idsToDelete = [...selectedIds.value];
  if (idsToDelete.length === 0) return;
  confirmingBulkDelete.value = false;
  try {
    const count = await clearMessages({ ids: idsToDelete }, getFilterParams());
    selectedIds.value = [];
    toast.add({
      title: `Deleted ${count} ${count === 1 ? 'message' : 'messages'}`,
      color: 'success',
    });
  }
  catch (e) {
    toast.add({
      title: 'Failed to delete selected messages',
      description: e instanceof Error ? e.message : 'Request failed',
      color: 'error',
    });
  }
};

const handleClearTopic = async () => {
  if (!selectedTopic.value) return;
  const topicToClear = selectedTopic.value;
  confirmingClearTopic.value = false;
  clearSelection();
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

// Keep selectedIds synced with currently visible rows
watch(messages, (rows) => {
  if (selectedIds.value.length === 0) return;
  const visible = new Set(rows.map(r => r.id));
  const filtered = selectedIds.value.filter(id => visible.has(id));
  if (filtered.length !== selectedIds.value.length) {
    selectedIds.value = filtered;
  }
});

// Live SSE stream management
let eventSource: EventSource | null = null;
let liveRefreshTimer: ReturnType<typeof setTimeout> | undefined;
const highlightTimers = new Map<string, ReturnType<typeof setTimeout>>();

const markMessageHighlighted = (id: string) => {
  if (!highlightedIds.value.includes(id)) {
    highlightedIds.value = [...highlightedIds.value, id];
  }
  const existing = highlightTimers.get(id);
  if (existing) clearTimeout(existing);
  highlightTimers.set(id, setTimeout(() => {
    highlightTimers.delete(id);
    highlightedIds.value = highlightedIds.value.filter(item => item !== id);
  }, 6000));
};

const scheduleLiveRefresh = () => {
  if (liveRefreshTimer) {
    clearTimeout(liveRefreshTimer);
  }
  liveRefreshTimer = setTimeout(() => {
    liveRefreshTimer = undefined;
    refresh(getFilterParams());
  }, 250);
};

const handleIncomingSseMessage = (evt: Event) => {
  const messageEvent = evt as MessageEvent<string>;
  if (messageEvent.data) {
    try {
      const parsed = JSON.parse(messageEvent.data) as { id?: string };
      if (typeof parsed.id === 'string' && parsed.id) {
        markMessageHighlighted(parsed.id);
      }
    }
    catch {
      // Ignore malformed SSE payload
    }
  }
  scheduleLiveRefresh();
};

const disconnectStream = () => {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  sseState.value = 'paused';
};

const connectStream = () => {
  disconnectStream();
  if (!liveEnabled.value || typeof EventSource === 'undefined') return;
  sseState.value = 'connecting';
  eventSource = new EventSource(buildStreamUrl());
  eventSource.addEventListener('open', () => {
    sseState.value = 'connected';
  });
  eventSource.addEventListener('connected', () => {
    sseState.value = 'connected';
  });
  eventSource.addEventListener('error', () => {
    if (liveEnabled.value) {
      sseState.value = 'reconnecting';
    }
  });
  eventSource.addEventListener('message', handleIncomingSseMessage);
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

// Page-level keyboard shortcuts: '/' focuses search, 'r' refreshes
const handlePageKeydown = (event: KeyboardEvent) => {
  if (isModalOpen.value) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target) {
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return;
    }
  }
  if (event.key === '/') {
    event.preventDefault();
    const input = searchFieldRef.value?.querySelector('input');
    input?.focus();
  }
  else if (event.key === 'r') {
    event.preventDefault();
    manualRefresh();
  }
};

let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;
let relativeTimeTimer: ReturnType<typeof setInterval> | undefined;

watch(
  () => [filters.value.topic, filters.value.priority, filters.value.tag, filters.value.startDate, filters.value.endDate],
  () => {
    confirmingClearTopic.value = false;
    clearSelection();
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
    clearSelection();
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

watch(apiToken, () => {
  refresh(getFilterParams());
  if (liveEnabled.value) {
    connectStream();
  }
});

onMounted(() => {
  loadTopics();
  loadTags();
  loadMessages(getFilterParams(offset.value));
  connectStream();
  relativeTimeTimer = setInterval(() => {
    nowMs.value = Date.now();
  }, 60_000);
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handlePageKeydown);
  }
});

onUnmounted(() => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  if (liveRefreshTimer) clearTimeout(liveRefreshTimer);
  if (relativeTimeTimer) clearInterval(relativeTimeTimer);
  for (const timer of highlightTimers.values()) {
    clearTimeout(timer);
  }
  highlightTimers.clear();
  disconnectStream();
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handlePageKeydown);
  }
});
</script>
