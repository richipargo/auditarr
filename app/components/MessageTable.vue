<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <UTable
      :data="messages"
      :columns="columns"
      :loading="loading"
      :ui="{ tr: 'cursor-pointer transition-colors hover:bg-elevated/60', th: 'px-2 py-2.5 sm:px-4 sm:py-3.5', td: 'px-2 py-3 sm:p-4' }"
      @select="(_, row) => $emit('select', row.original)"
    >
      <!-- Select all header checkbox -->
      <template #select-header>
        <div class="flex justify-center">
          <UCheckbox
            :model-value="headerSelectState"
            aria-label="Select all messages"
            @update:model-value="toggleSelectAll"
          />
        </div>
      </template>

      <!-- Row checkbox -->
      <template #select-cell="{ row }">
        <div class="flex justify-center" @click.stop>
          <UCheckbox
            :model-value="isSelected(row.original.id)"
            aria-label="Select message"
            @update:model-value="(val) => toggleRowSelection(row.original.id, Boolean(val))"
          />
        </div>
      </template>

      <!-- Priority header — accessible on mobile while compact -->
      <template #priority-header>
        <span class="sr-only sm:not-sr-only">Priority</span>
      </template>

      <!-- Priority — semantic colored dot -->
      <template #priority-cell="{ row }">
        <div class="flex justify-center">
          <span
            :class="getPriorityDotClass(row.original.priority)"
            class="inline-block w-2.5 h-2.5 rounded-full"
            :title="getPriorityLabel(row.original.priority)"
          />
        </div>
      </template>

      <!-- Topic — brand icon + clickable badge -->
      <template #topic-cell="{ row }">
        <button
          type="button"
          class="inline-flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
          :title="`Filter by topic: ${row.original.topic}`"
          @click.stop="$emit('filter-topic', row.original.topic)"
        >
          <UIcon
            :name="getTopicIcon(row.original.topic)"
            class="w-4 h-4 flex-shrink-0"
          />
          <UBadge
            :color="getTopicColor(row.original.topic)"
            variant="soft"
            size="sm"
          >
            {{ row.original.topic }}
          </UBadge>
        </button>
      </template>

      <!-- Message — mobile topic/time row + optional thumbnail + title + preview + mobile tags -->
      <template #message-cell="{ row }">
        <div class="flex items-start gap-3 min-w-0">
          <img
            v-if="getThumbnail(row.original)"
            :src="getThumbnail(row.original)"
            :alt="row.original.title || row.original.topic"
            loading="lazy"
            class="w-8 h-11 rounded object-cover border border-default shrink-0 hidden sm:block"
            @error="handleThumbnailError(getThumbnail(row.original))"
          >
          <div class="min-w-0 flex-1">
            <div class="sm:hidden flex items-center justify-between gap-2 mb-1">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 cursor-pointer hover:opacity-80 transition-opacity min-w-0"
                :aria-label="`Filter messages by topic ${row.original.topic}`"
                @click.stop="$emit('filter-topic', row.original.topic)"
              >
                <UIcon
                  :name="getTopicIcon(row.original.topic)"
                  class="w-3.5 h-3.5 flex-shrink-0"
                />
                <UBadge
                  :color="getTopicColor(row.original.topic)"
                  variant="soft"
                  size="xs"
                >
                  {{ row.original.topic }}
                </UBadge>
              </button>
              <span
                class="text-xs text-dimmed whitespace-nowrap shrink-0"
                :title="new Date(row.original.time).toLocaleString()"
              >
                {{ formatRelativeTime(row.original.time, nowMs) }}
              </span>
            </div>
            <div class="flex items-center gap-2 min-w-0">
              <p class="font-medium text-highlighted line-clamp-1 break-words min-w-0">
                {{ row.original.title || truncate(row.original.message, 80) }}
              </p>
              <UBadge
                v-if="isHighlighted(row.original.id)"
                color="primary"
                variant="soft"
                size="xs"
                class="shrink-0"
              >
                New
              </UBadge>
            </div>
            <p v-if="row.original.title && row.original.message" class="text-sm text-muted mt-0.5 line-clamp-2 break-words">
              {{ truncate(row.original.message, 120) }}
            </p>
            <div v-if="row.original.tags?.length" class="md:hidden flex flex-wrap items-center gap-1 mt-1.5">
              <button
                v-for="tag in row.original.tags.slice(0, 2)"
                :key="tag"
                type="button"
                class="inline-flex cursor-pointer hover:opacity-80 transition-opacity"
                :aria-label="`Filter messages by tag ${tag}`"
                @click.stop="$emit('filter-tag', tag)"
              >
                <UBadge
                  color="neutral"
                  variant="subtle"
                  size="xs"
                >
                  {{ tag }}
                </UBadge>
              </button>
              <span
                v-if="row.original.tags.length > 2"
                class="text-xs text-dimmed"
                :title="row.original.tags.slice(2).join(', ')"
              >
                +{{ row.original.tags.length - 2 }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- Time (desktop/tablet) -->
      <template #time-cell="{ row }">
        <span
          class="text-sm text-muted whitespace-nowrap"
          :title="new Date(row.original.time).toLocaleString()"
        >
          {{ formatRelativeTime(row.original.time, nowMs) }}
        </span>
      </template>

      <!-- Tags (clickable, hidden on narrow screens) -->
      <template #tags-cell="{ row }">
        <div v-if="row.original.tags?.length" class="flex flex-wrap gap-1">
          <button
            v-for="tag in row.original.tags.slice(0, 2)"
            :key="tag"
            type="button"
            class="inline-flex cursor-pointer hover:opacity-80 transition-opacity"
            :title="`Filter by tag: ${tag}`"
            @click.stop="$emit('filter-tag', tag)"
          >
            <UBadge
              color="neutral"
              variant="subtle"
              size="sm"
            >
              {{ tag }}
            </UBadge>
          </button>
          <span
            v-if="row.original.tags.length > 2"
            class="text-sm text-dimmed"
            :title="row.original.tags.slice(2).join(', ')"
          >
            +{{ row.original.tags.length - 2 }}
          </span>
        </div>
      </template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import type { MessageResponse } from '~/utils/api';
import { formatRelativeTime } from '~/utils/formatTime';
import { getTopicIcon, getTopicColor } from '~/utils/topicIcons';

const props = withDefaults(defineProps<{
  messages: MessageResponse[];
  loading?: boolean;
  selectable?: boolean;
  selectedIds?: string[];
  highlightedIds?: string[];
  nowMs?: number;
}>(), {
  loading: false,
  selectable: false,
  selectedIds: () => [],
  highlightedIds: () => [],
  nowMs: undefined,
});

const emit = defineEmits<{
  select: [message: MessageResponse];
  'update:selectedIds': [ids: string[]];
  'filter-topic': [topic: string];
  'filter-tag': [tag: string];
}>();

const failedThumbnails = ref<Set<string>>(new Set());

const selectedSet = computed(() => new Set(props.selectedIds));
const highlightedSet = computed(() => new Set(props.highlightedIds));

const isSelected = (id: string) => selectedSet.value.has(id);
const isHighlighted = (id: string) => highlightedSet.value.has(id);

const headerSelectState = computed<boolean | 'indeterminate'>(() => {
  if (props.messages.length === 0) return false;
  const selectedCount = props.messages.filter(m => selectedSet.value.has(m.id)).length;
  if (selectedCount === 0) return false;
  if (selectedCount === props.messages.length) return true;
  return 'indeterminate';
});

const toggleSelectAll = (value: boolean | 'indeterminate') => {
  if (value === true) {
    emit('update:selectedIds', props.messages.map(m => m.id));
  }
  else {
    emit('update:selectedIds', []);
  }
};

const toggleRowSelection = (id: string, checked: boolean) => {
  const next = new Set(props.selectedIds);
  if (checked) {
    next.add(id);
  }
  else {
    next.delete(id);
  }
  emit('update:selectedIds', Array.from(next));
};

const columns = computed<TableColumn<MessageResponse>[]>(() => {
  const cols: TableColumn<MessageResponse>[] = [];
  if (props.selectable) {
    cols.push({
      id: 'select',
      header: '',
      meta: { class: { th: 'w-9 sm:w-10', td: 'w-9 sm:w-10' } },
    });
  }
  cols.push(
    {
      accessorKey: 'priority',
      header: 'Priority',
      meta: { class: { th: 'w-7 sm:w-16 text-center', td: 'w-7 sm:w-16' } },
    },
    {
      accessorKey: 'topic',
      header: 'Topic',
      meta: { class: { th: 'w-36 hidden sm:table-cell', td: 'w-36 hidden sm:table-cell' } },
    },
    {
      accessorKey: 'message',
      header: 'Message',
      meta: { class: { th: 'min-w-0 sm:min-w-[220px]', td: 'whitespace-normal max-w-none sm:max-w-md' } },
    },
    {
      accessorKey: 'time',
      header: 'Time',
      meta: { class: { th: 'w-32 hidden sm:table-cell', td: 'w-32 hidden sm:table-cell' } },
    },
    {
      accessorKey: 'tags',
      header: 'Tags',
      meta: { class: { th: 'w-40 hidden md:table-cell', td: 'w-40 hidden md:table-cell' } },
    },
  );
  return cols;
});

const getThumbnail = (msg: MessageResponse): string => {
  const url = msg.metadata?.poster ?? msg.metadata?.posterUrl ?? msg.metadata?.thumbnail ?? '';
  if (!url || failedThumbnails.value.has(url)) return '';
  return url;
};

const handleThumbnailError = (url: string) => {
  if (!url) return;
  const next = new Set(failedThumbnails.value);
  next.add(url);
  failedThumbnails.value = next;
};

const truncate = (str: string, length: number) => {
  if (!str) return '';
  return str.length > length ? str.substring(0, length) + '...' : str;
};

const getPriorityLabel = (priority: number) => {
  return { 1: 'Min', 2: 'Low', 3: 'Default', 4: 'High', 5: 'Urgent' }[priority] ?? 'Default';
};

const getPriorityDotClass = (priority: number) => {
  return {
    1: 'bg-accented',
    2: 'bg-info',
    3: 'bg-success',
    4: 'bg-warning',
    5: 'bg-error',
  }[priority] ?? 'bg-success';
};
</script>
