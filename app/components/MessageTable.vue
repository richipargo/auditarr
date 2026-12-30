<template>
  <div class="border border-default bg-default overflow-hidden">
    <UTable
      :data="messages"
      :columns="columns"
      :loading="loading"
      :ui="{
        thead: 'bg-muted/60 border-b border-default',
        th: 'px-2 py-2 sm:px-3.5 sm:py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-dimmed',
        td: 'px-2 py-2.5 sm:px-3.5 sm:py-3',
        tr: 'cursor-pointer transition-colors hover:bg-muted/70',
      }"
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

      <!-- Priority — sharp signal square -->
      <template #priority-cell="{ row }">
        <div class="flex justify-center">
          <span
            :class="[getPrioritySquareClass(row.original.priority), row.original.acknowledgedAt ? 'opacity-40' : '']"
            class="inline-block w-2 h-2"
            :title="getPriorityLabel(row.original.priority)"
          />
        </div>
      </template>

      <!-- Topic — monochrome icon + plain mono text -->
      <template #topic-cell="{ row }">
        <button
          type="button"
          class="inline-flex items-center gap-2 cursor-pointer text-default hover:text-highlighted transition-colors"
          :title="`Filter by topic: ${row.original.topic}`"
          @click.stop="$emit('filter-topic', row.original.topic)"
        >
          <UIcon
            :name="getTopicIcon(row.original.topic)"
            class="w-3.5 h-3.5 text-muted flex-shrink-0"
          />
          <span class="font-mono text-xs">
            {{ row.original.topic }}
          </span>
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
            class="w-8 h-11 object-cover border border-default shrink-0 hidden sm:block"
            @error="handleThumbnailError(getThumbnail(row.original))"
          >
          <div class="min-w-0 flex-1">
            <div class="sm:hidden flex items-center justify-between gap-2 mb-1">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 cursor-pointer text-muted hover:text-highlighted transition-colors min-w-0"
                :aria-label="`Filter messages by topic ${row.original.topic}`"
                @click.stop="$emit('filter-topic', row.original.topic)"
              >
                <UIcon
                  :name="getTopicIcon(row.original.topic)"
                  class="w-3.5 h-3.5 flex-shrink-0"
                />
                <span class="font-mono text-xs truncate">
                  {{ row.original.topic }}
                </span>
              </button>
              <span
                class="font-mono text-[11px] text-dimmed whitespace-nowrap shrink-0 tabular-nums"
                :title="new Date(row.original.time).toLocaleString()"
              >
                {{ formatRelativeTime(row.original.time, nowMs) }}
              </span>
            </div>
            <div class="flex items-center gap-2 min-w-0">
              <p class="text-sm font-medium text-highlighted line-clamp-1 break-words min-w-0">
                {{ row.original.title || truncate(row.original.message, 80) }}
              </p>
              <span
                v-if="isHighlighted(row.original.id)"
                class="border border-default bg-elevated px-1 py-0.5 font-mono text-[10px] uppercase tracking-wider text-highlighted shrink-0"
              >
                New
              </span>
              <span
                v-if="row.original.acknowledgedAt"
                class="border border-default px-1 py-0.5 font-mono text-[10px] uppercase tracking-wider text-dimmed shrink-0"
                :title="`Acknowledged ${new Date(row.original.acknowledgedAt).toLocaleString()}`"
              >
                ACK
              </span>
            </div>
            <p v-if="row.original.title && row.original.message" class="text-xs text-muted mt-0.5 line-clamp-2 break-words">
              {{ truncate(row.original.message, 120) }}
            </p>
            <div v-if="row.original.tags?.length" class="md:hidden flex flex-wrap items-center gap-1 mt-1.5">
              <button
                v-for="tag in row.original.tags.slice(0, 2)"
                :key="tag"
                type="button"
                class="inline-flex border border-default bg-muted/50 hover:border-accented px-1.5 py-0.5 font-mono text-[10px] text-muted hover:text-highlighted cursor-pointer transition-colors"
                :aria-label="`Filter messages by tag ${tag}`"
                @click.stop="$emit('filter-tag', tag)"
              >
                {{ tag }}
              </button>
              <span
                v-if="row.original.tags.length > 2"
                class="font-mono text-[10px] text-dimmed"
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
          class="font-mono text-xs text-dimmed whitespace-nowrap tabular-nums"
          :title="new Date(row.original.time).toLocaleString()"
        >
          {{ formatRelativeTime(row.original.time, nowMs) }}
        </span>
      </template>

      <!-- Tags (clickable sharp mono chips, hidden on narrow screens) -->
      <template #tags-cell="{ row }">
        <div v-if="row.original.tags?.length" class="flex flex-wrap items-center gap-1">
          <button
            v-for="tag in row.original.tags.slice(0, 2)"
            :key="tag"
            type="button"
            class="inline-flex border border-default bg-muted/50 hover:border-accented px-1.5 py-0.5 font-mono text-[11px] text-muted hover:text-highlighted cursor-pointer transition-colors"
            :title="`Filter by tag: ${tag}`"
            @click.stop="$emit('filter-tag', tag)"
          >
            {{ tag }}
          </button>
          <span
            v-if="row.original.tags.length > 2"
            class="font-mono text-[11px] text-dimmed tabular-nums"
            :title="row.original.tags.slice(2).join(', ')"
          >
            +{{ row.original.tags.length - 2 }}
          </span>
        </div>
      </template>
    </UTable>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import type { MessageResponse } from '~/utils/api';
import { formatRelativeTime } from '~/utils/formatTime';
import { getTopicIcon } from '~/utils/topicIcons';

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

const getPrioritySquareClass = (priority: number) => {
  return {
    1: 'bg-accented/50',
    2: 'bg-accented',
    3: 'bg-inverted/45',
    4: 'bg-warning',
    5: 'bg-error',
  }[priority] ?? 'bg-inverted/45';
};
</script>
