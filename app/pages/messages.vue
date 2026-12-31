<template>
  <UContainer class="py-5 sm:py-6">
    <!-- Top Header Strip -->
    <div class="border-b border-default pb-4 mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="swiss-label">
          Audit Log / Stream
        </p>
        <h1 class="text-xl font-semibold text-highlighted tracking-tight mt-1">
          Messages
        </h1>
        <p class="font-mono text-xs text-muted mt-1 tabular-nums">
          {{ total.toLocaleString() }} total &middot; {{ topics.length }} {{ topics.length === 1 ? 'topic' : 'topics' }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          :title="liveButtonTitle"
          @click="toggleLive"
        >
          <span class="inline-flex items-center gap-1.5 font-mono text-xs">
            <span
              class="w-1.5 h-1.5 shrink-0"
              :class="liveSquareClass"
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
          <span class="font-mono text-xs">Refresh</span>
        </UButton>

        <UDropdownMenu :items="exportItems">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-heroicons-arrow-down-tray"
            trailing-icon="i-heroicons-chevron-down"
          >
            <span class="font-mono text-xs">Export</span>
          </UButton>
        </UDropdownMenu>
      </div>
    </div>

    <!-- Filters -->
    <div class="border border-default bg-muted/40 p-3 sm:p-4 mb-4">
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
        <!-- Quick date presets & acknowledgment filter -->
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date range presets">
            <span class="swiss-label mr-1">Range</span>
            <div class="inline-flex items-center border border-default bg-default divide-x divide-default">
              <button
                v-for="preset in datePresets"
                :key="preset.id"
                type="button"
                class="px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer"
                :class="activeDatePreset === preset.id
                  ? 'bg-inverted text-inverted font-medium'
                  : 'text-muted hover:text-highlighted hover:bg-muted'"
                @click="applyDatePreset(preset.id)"
              >
                {{ preset.label }}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Acknowledgment filter">
            <span class="swiss-label mr-1">Status</span>
            <div class="inline-flex items-center border border-default bg-default divide-x divide-default">
              <button
                v-for="opt in statusOptions"
                :key="opt.id"
                type="button"
                class="px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer"
                :class="filters.status === opt.id
                  ? 'bg-inverted text-inverted font-medium'
                  : 'text-muted hover:text-highlighted hover:bg-muted'"
                @click="filters.status = opt.id"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <span class="hidden md:inline-flex items-center gap-1 font-mono text-[11px] text-dimmed">
            <kbd class="bg-default border border-default px-1">/</kbd> search
            <kbd class="bg-default border border-default px-1 ml-1">r</kbd> refresh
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

    <!-- Unified hairline metrics strip — clickable SQL-aggregated totals matching active filters -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-px bg-(--ui-border) border border-default mb-4">
      <button
        type="button"
        class="bg-default px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 text-left transition-colors hover:bg-muted cursor-pointer border-t-2 border-t-transparent"
        :title="hasActiveFilters ? 'Clear all filters' : 'Total messages'"
        @click="hasActiveFilters && clearFilters()"
      >
        <span class="swiss-label">messages</span>
        <span class="text-lg sm:text-xl font-semibold font-mono text-highlighted leading-tight tabular-nums">{{ total.toLocaleString() }}</span>
      </button>

      <button
        type="button"
        class="bg-default px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 text-left transition-colors hover:bg-muted cursor-pointer border-t-2"
        :class="selectedTopic ? 'border-t-highlighted bg-elevated/60' : 'border-t-transparent'"
        :title="selectedTopic ? 'Clear topic filter' : 'Total topics'"
        @click="selectedTopic && (filters.topic = 'all')"
      >
        <span class="swiss-label">topics</span>
        <span class="text-lg sm:text-xl font-semibold font-mono text-highlighted leading-tight tabular-nums">{{ topics.length.toLocaleString() }}</span>
      </button>

      <button
        type="button"
        class="bg-default px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 text-left transition-colors hover:bg-muted cursor-pointer border-t-2"
        :class="filters.priority === '4+' ? 'border-t-warning bg-elevated/60' : 'border-t-transparent'"
        title="Toggle High & Urgent (4+) filter"
        @click="toggleHighPriorityFilter"
      >
        <span class="swiss-label">high priority</span>
        <span
          class="text-lg sm:text-xl font-semibold font-mono leading-tight tabular-nums"
          :class="highPriorityCount > 0 ? 'text-warning' : 'text-highlighted'"
        >
          {{ highPriorityCount.toLocaleString() }}
        </span>
      </button>

      <button
        type="button"
        class="bg-default px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 text-left transition-colors hover:bg-muted cursor-pointer border-t-2"
        :class="activeDatePreset === '24h' ? 'border-t-highlighted bg-elevated/60' : 'border-t-transparent'"
        title="Toggle last 24h filter"
        @click="toggleLast24hFilter"
      >
        <span class="swiss-label">in last 24h</span>
        <span class="text-lg sm:text-xl font-semibold font-mono text-highlighted leading-tight tabular-nums">{{ recentCount.toLocaleString() }}</span>
      </button>
    </div>

    <!-- Content -->
    <div class="min-h-[400px]">
      <!-- Error -->
      <UAlert
        v-if="error"
        color="error"
        variant="outline"
        icon="i-heroicons-exclamation-circle"
        title="Failed to load messages"
        :description="error.message"
        class="mb-4"
      >
        <template #actions>
          <div class="flex items-center gap-2">
            <UButton
              v-if="isAuthError"
              color="neutral"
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
      <div v-else-if="loading && messages.length === 0" class="border border-default bg-default divide-y divide-default">
        <div
          v-for="row in 5"
          :key="row"
          class="flex items-center gap-4 px-4 py-4"
        >
          <USkeleton class="h-4 w-4 flex-shrink-0" />
          <USkeleton class="h-2 w-2 flex-shrink-0" />
          <USkeleton class="h-4 w-24 flex-shrink-0" />
          <div class="flex-1 space-y-2 min-w-0">
            <USkeleton class="h-4 w-2/3" />
            <USkeleton class="h-3 w-1/2" />
          </div>
          <USkeleton class="h-3 w-16 hidden sm:block flex-shrink-0" />
        </div>
      </div>

      <!-- Empty -->
      <div v-else-if="messages.length === 0" class="border border-default bg-muted/20 flex flex-col items-center justify-center py-16 px-4 text-center">
        <UIcon name="i-heroicons-inbox" class="w-8 h-8 text-dimmed mb-3" />
        <p class="font-medium text-default">No messages found</p>
        <p v-if="!hasActiveFilters" class="text-sm text-muted mt-1 max-w-sm">
          Incoming notifications sent to <code class="font-mono text-default bg-elevated px-1">/api/{topic}</code>
          or <code class="font-mono text-default bg-elevated px-1">/api/webhooks/{source}</code> will appear here.
        </p>
        <UButton
          v-if="hasActiveFilters"
          variant="outline"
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
          class="flex flex-wrap items-center justify-between gap-3 border border-accented bg-elevated px-4 py-2 mb-3"
        >
          <span class="font-mono text-xs font-medium text-highlighted tabular-nums">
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
                v-if="selectedAcknowledgeableIds.length > 0"
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-heroicons-check"
                @click="handleBulkAcknowledge"
              >
                Acknowledge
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
      @acknowledge="handleAcknowledgeMessage"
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
  acknowledgeSingle,
  acknowledgeBulk,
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

function initialStatusFilter(): 'all' | 'unacknowledged' | 'acknowledged' {
  const ack = queryString('acknowledged');
  if (ack === 'false' || ack === '0') return 'unacknowledged';
  if (ack === 'true' || ack === '1') return 'acknowledged';
  return 'all';
}

const filters = ref({
  topic: queryString('topic') || 'all',
  priority: initialPriorityFilter(),
  tag: queryString('tag') || 'all',
  status: initialStatusFilter(),
  search: queryString('search'),
  startDate: queryString('startDate'),
  endDate: queryString('endDate'),
});

const statusOptions = [
  { id: 'all', label: 'All' },
  { id: 'unacknowledged', label: 'Unack' },
  { id: 'acknowledged', label: 'Ack' },
] as const;

const initialPage = Math.max(1, Number.parseInt(queryString('page') || '1', 10) || 1);
offset.value = (initialPage - 1) * limit.value;

const liveEnabled = ref(true);
const sseState = ref<'connected' | 'connecting' | 'reconnecting' | 'paused'>('paused');
const confirmingClearTopic = ref(false);
const selectedIds = ref<string[]>([]);
const selectedAcknowledgeableIds = computed(() => {
  const selectedSet = new Set(selectedIds.value);
  return messages.value
    .filter(m => selectedSet.has(m.id) && m.priority >= 4 && !m.acknowledgedAt)
    .map(m => m.id);
});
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
  || filters.value.status !== 'all'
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

const liveSquareClass = computed(() => {
  if (!liveEnabled.value || sseState.value === 'paused') return 'bg-accented';
  if (sseState.value === 'connected') return 'bg-success';
  return 'bg-warning';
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
  if (filters.value.status === 'unacknowledged') {
    params.acknowledged = false;
  }
  else if (filters.value.status === 'acknowledged') {
    params.acknowledged = true;
  }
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
  if (filters.value.status === 'unacknowledged') {
    query.acknowledged = 'false';
  }
  else if (filters.value.status === 'acknowledged') {
    query.acknowledged = 'true';
  }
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
    status: 'all',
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

const handleAcknowledgeMessage = async (id: string, acknowledged: boolean) => {
  try {
    const updated = await acknowledgeSingle(id, acknowledged, getFilterParams());
    if (selectedMessage.value?.id === id) {
      selectedMessage.value = updated;
    }
    toast.add({
      title: acknowledged ? 'Alert acknowledged' : 'Alert reopened',
      color: 'success',
    });
  }
  catch (e) {
    if (isUnauthorizedError(e)) {
      openAuthModal();
      return;
    }
    toast.add({
      title: 'Failed to update message',
      description: e instanceof Error ? e.message : 'Request failed',
      color: 'error',
    });
  }
};

const handleBulkAcknowledge = async () => {
  const idsToAck = [...selectedAcknowledgeableIds.value];
  if (idsToAck.length === 0) return;
  try {
    const count = await acknowledgeBulk({ ids: idsToAck, acknowledged: true }, getFilterParams());
    selectedIds.value = [];
    toast.add({
      title: `Acknowledged ${count} ${count === 1 ? 'message' : 'messages'}`,
      color: 'success',
    });
  }
  catch (e) {
    if (isUnauthorizedError(e)) {
      openAuthModal();
      return;
    }
    toast.add({
      title: 'Failed to acknowledge selected messages',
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
  eventSource.addEventListener('updated', scheduleLiveRefresh);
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
  () => [filters.value.topic, filters.value.priority, filters.value.tag, filters.value.status, filters.value.startDate, filters.value.endDate],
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
