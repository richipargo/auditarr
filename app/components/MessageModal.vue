<template>
  <UModal v-model:open="isOpen" :ui="modalUi">
    <template #title>
      <span class="flex flex-wrap items-center gap-2 mb-2">
        <UIcon
          :name="getTopicIcon(message.topic)"
          class="w-5 h-5 text-dimmed flex-shrink-0"
        />
        <UBadge
          :color="getTopicColor(message.topic)"
          variant="soft"
          size="sm"
        >
          {{ message.topic }}
        </UBadge>
        <UBadge
          v-if="message.priority !== 3"
          :color="getPriorityBadgeColor(message.priority)"
          variant="soft"
          size="sm"
        >
          {{ getPriorityLabel(message.priority) }}
        </UBadge>
      </span>
      <span class="block text-lg font-semibold text-highlighted leading-snug break-words">
        {{ message.title || 'Untitled Message' }}
      </span>
    </template>

    <template #description>
      {{ formatDate(message.time) }}
    </template>

    <template #close>
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-heroicons-x-mark"
        aria-label="Close modal"
        class="absolute top-4 end-4"
      />
    </template>

    <template #body>
      <!-- Message body -->
      <div class="rounded-md bg-elevated/60 ring ring-default/60 p-4">
        <p class="text-sm leading-relaxed text-default whitespace-pre-wrap break-words">
          {{ message.message }}
        </p>
      </div>

      <!-- Images -->
      <div v-if="extractedImages.length > 0" class="border-t border-default pt-4">
        <h4 class="text-xs font-semibold text-dimmed uppercase tracking-wider mb-3">
          Images
        </h4>
        <div class="flex flex-wrap gap-3">
          <a
            v-for="img in extractedImages"
            :key="img"
            :href="img"
            target="_blank"
            rel="noopener noreferrer"
            class="block rounded-lg border border-default overflow-hidden transition-all hover:ring-2 hover:ring-primary/50"
          >
            <img
              :src="img"
              :alt="message.title || 'Notification image'"
              loading="lazy"
              class="max-w-48 max-h-48 object-contain"
              @error="handleImageError(img)"
            >
          </a>
        </div>
      </div>

      <!-- External Links -->
      <div v-if="extractedLinks.length > 0" class="border-t border-default pt-4">
        <h4 class="text-xs font-semibold text-dimmed uppercase tracking-wider mb-3">
          Links
        </h4>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="(link, idx) in extractedLinks"
            :key="idx"
            :to="link.url"
            target="_blank"
            rel="noopener noreferrer"
            variant="outline"
            size="sm"
            icon="i-heroicons-arrow-top-right-on-square"
          >
            {{ link.label }}
          </UButton>
        </div>
      </div>

      <!-- Tags -->
      <div v-if="message.tags?.length" class="border-t border-default pt-4">
        <h4 class="text-xs font-semibold text-dimmed uppercase tracking-wider mb-3">
          Tags
        </h4>
        <div class="flex flex-wrap gap-1.5">
          <UBadge
            v-for="tag in message.tags"
            :key="tag"
            color="neutral"
            variant="subtle"
            size="sm"
          >
            {{ tag }}
          </UBadge>
        </div>
      </div>

      <!-- Metadata -->
      <div class="border-t border-default pt-4">
        <h4 class="text-xs font-semibold text-dimmed uppercase tracking-wider mb-3">
          Details
        </h4>
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div class="min-w-0">
            <dt class="text-muted">Message ID</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.id }}
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted">Priority</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ getPriorityLabel(message.priority) }} ({{ message.priority }}/5)
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted">Topic</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.topic }}
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted">Sent</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ new Date(message.time).toLocaleString() }}
            </dd>
          </div>
        </dl>
      </div>

      <!-- Rich Metadata (Radarr/Sonarr/Prowlarr/Zerobyte/Portabase/Shelfmark) -->
      <div
        v-if="hasRichMetadata"
        class="border-t border-default pt-4"
      >
        <h4 class="text-xs font-semibold text-dimmed uppercase tracking-wider mb-3">
          {{ metadataSectionTitle }}
        </h4>
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div v-if="message.metadata?.quality" class="min-w-0">
            <dt class="text-muted">Quality</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.quality }}
            </dd>
          </div>

          <div v-if="message.metadata?.size" class="min-w-0">
            <dt class="text-muted">Size</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.size }}
            </dd>
          </div>

          <div v-if="message.metadata?.releaseGroup" class="min-w-0">
            <dt class="text-muted">Release Group</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.releaseGroup }}
            </dd>
          </div>

          <div v-if="message.metadata?.indexer" class="min-w-0">
            <dt class="text-muted">Indexer</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.indexer }}
            </dd>
          </div>

          <div v-if="message.metadata?.downloadClient" class="min-w-0">
            <dt class="text-muted">Download Client</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.downloadClient }}
            </dd>
          </div>

          <div v-if="message.metadata?.source" class="min-w-0">
            <dt class="text-muted">Source</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.source }}
            </dd>
          </div>

          <div v-if="message.metadata?.seriesName" class="min-w-0">
            <dt class="text-muted">Series</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.seriesName }}
            </dd>
          </div>

          <div v-if="message.metadata?.episodeTitle" class="min-w-0">
            <dt class="text-muted">Episode</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.episodeTitle }}
            </dd>
          </div>

          <div v-if="formattedEpisodeNumber" class="min-w-0">
            <dt class="text-muted">Episode #</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ formattedEpisodeNumber }}
            </dd>
          </div>

          <div v-if="message.metadata?.movieTitle" class="min-w-0">
            <dt class="text-muted">Movie</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.movieTitle }}
            </dd>
          </div>

          <div v-if="message.metadata?.movieYear" class="min-w-0">
            <dt class="text-muted">Year</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.movieYear }}
            </dd>
          </div>

          <div v-if="message.metadata?.customFormatScore !== undefined" class="min-w-0">
            <dt class="text-muted">CF Score</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.customFormatScore }}
            </dd>
          </div>

          <div v-if="message.metadata?.fileName" class="min-w-0 sm:col-span-2">
            <dt class="text-muted">File Name</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.fileName }}
            </dd>
          </div>

          <div v-if="message.metadata?.categories?.length" class="min-w-0">
            <dt class="text-muted">Categories</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.categories.join(', ') }}
            </dd>
          </div>

          <div v-if="message.metadata?.indexerFlags?.length" class="min-w-0">
            <dt class="text-muted">Indexer Flags</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.indexerFlags.join(', ') }}
            </dd>
          </div>

          <div v-if="message.metadata?.genres?.length" class="min-w-0">
            <dt class="text-muted">Genres</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.genres.join(', ') }}
            </dd>
          </div>

          <div v-if="message.metadata?.grabTrigger" class="min-w-0">
            <dt class="text-muted">Trigger</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.grabTrigger }}
            </dd>
          </div>

          <div v-if="message.metadata?.host" class="min-w-0">
            <dt class="text-muted">Host</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.host }}
            </dd>
          </div>

          <div v-if="message.metadata?.healthType" class="min-w-0">
            <dt class="text-muted">Health Check</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.healthType }}
            </dd>
          </div>

          <div v-if="formattedVersionChange" class="min-w-0">
            <dt class="text-muted">Version</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ formattedVersionChange }}
            </dd>
          </div>

          <div v-if="formattedPublishDate" class="min-w-0">
            <dt class="text-muted">Published</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ formattedPublishDate }}
            </dd>
          </div>

          <div v-if="message.metadata?.filePath" class="min-w-0 sm:col-span-2">
            <dt class="text-muted">Path</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.filePath }}
            </dd>
          </div>

          <div v-if="message.metadata?.eventName" class="min-w-0">
            <dt class="text-muted">Event</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.eventName }}
            </dd>
          </div>

          <div v-if="message.metadata?.level" class="min-w-0">
            <dt class="text-muted">Level</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.level }}
            </dd>
          </div>

          <div v-if="message.metadata?.status" class="min-w-0">
            <dt class="text-muted">Status</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.status }}
            </dd>
          </div>

          <div v-if="message.metadata?.backupPhase" class="min-w-0">
            <dt class="text-muted">Phase</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.backupPhase }}
            </dd>
          </div>

          <div v-if="message.metadata?.volume" class="min-w-0">
            <dt class="text-muted">Volume</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.volume }}
            </dd>
          </div>

          <div v-if="message.metadata?.repository" class="min-w-0">
            <dt class="text-muted">Repository</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.repository }}
            </dd>
          </div>

          <div v-if="message.metadata?.schedule" class="min-w-0">
            <dt class="text-muted">Schedule</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.schedule }}
            </dd>
          </div>

          <div v-if="message.metadata?.databaseName" class="min-w-0">
            <dt class="text-muted">Database</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.databaseName }}
            </dd>
          </div>

          <div v-if="message.metadata?.agent" class="min-w-0">
            <dt class="text-muted">Agent</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.agent }}
            </dd>
          </div>

          <div v-if="message.metadata?.duration" class="min-w-0">
            <dt class="text-muted">Duration</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.duration }}
            </dd>
          </div>

          <div v-if="message.metadata?.filesProcessed" class="min-w-0">
            <dt class="text-muted">Files Processed</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.filesProcessed }}
            </dd>
          </div>

          <div v-if="message.metadata?.snapshotId" class="min-w-0">
            <dt class="text-muted">Snapshot</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.snapshotId }}
            </dd>
          </div>

          <div v-if="message.metadata?.jobId" class="min-w-0">
            <dt class="text-muted">Job ID</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.jobId }}
            </dd>
          </div>

          <div v-if="message.metadata?.actor" class="min-w-0">
            <dt class="text-muted">Actor</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.actor }}
            </dd>
          </div>

          <div v-if="message.metadata?.target" class="min-w-0">
            <dt class="text-muted">Target</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.target }}
            </dd>
          </div>

          <div v-if="message.metadata?.bookTitle" class="min-w-0">
            <dt class="text-muted">Book</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.bookTitle }}
            </dd>
          </div>

          <div v-if="message.metadata?.author" class="min-w-0">
            <dt class="text-muted">Author</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.author }}
            </dd>
          </div>

          <div v-if="message.metadata?.format" class="min-w-0">
            <dt class="text-muted">Format</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.format }}
            </dd>
          </div>

          <div v-if="message.metadata?.contentType" class="min-w-0">
            <dt class="text-muted">Content Type</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.contentType }}
            </dd>
          </div>
        </dl>
      </div>

      <!-- Actions -->
      <div
        v-if="message.click || message.actions?.length"
        class="border-t border-default pt-4"
      >
        <h4 class="text-xs font-semibold text-dimmed uppercase tracking-wider mb-3">
          Actions
        </h4>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="message.click"
            :to="message.click"
            target="_blank"
            rel="noopener noreferrer"
            variant="soft"
            size="sm"
            icon="i-heroicons-arrow-top-right-on-square"
          >
            View Details
          </UButton>
          <template v-for="(action, idx) in message.actions" :key="idx">
            <UButton
              v-if="action.action === 'http'"
              variant="soft"
              size="sm"
              icon="i-heroicons-cursor-arrow-rays"
              :disabled="!action.url"
              :loading="runningActionIndex === idx"
              @click="runHttpAction(action, idx)"
            >
              {{ action.label }}
            </UButton>
            <UButton
              v-else
              :to="action.url"
              target="_blank"
              rel="noopener noreferrer"
              variant="soft"
              size="sm"
              :disabled="!action.url"
              icon="i-heroicons-eye"
            >
              {{ action.label }}
            </UButton>
          </template>
        </div>
      </div>

      <!-- Raw JSON Payload (debug) -->
      <div
        v-if="rawPayloadJson"
        class="border-t border-default pt-4"
      >
        <UCollapsible v-model:open="rawPayloadOpen">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            class="w-full justify-between px-3 py-2"
            :aria-expanded="rawPayloadOpen"
          >
            <span class="flex items-center gap-2 text-xs font-semibold text-dimmed uppercase tracking-wider">
              <UIcon name="i-heroicons-code-bracket" class="w-4 h-4 flex-shrink-0" />
              Raw JSON Payload
            </span>
            <span class="flex items-center gap-2">
              <UBadge color="neutral" variant="subtle" size="sm">
                {{ rawPayloadKeyCount }} {{ rawPayloadKeyCount === 1 ? 'key' : 'keys' }}
              </UBadge>
              <UIcon
                name="i-heroicons-chevron-down"
                class="w-4 h-4 text-dimmed transition-transform duration-200"
                :class="{ 'rotate-180': rawPayloadOpen }"
              />
            </span>
          </UButton>

          <template #content>
            <div class="mt-2 rounded-md border border-default overflow-hidden">
              <div class="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-default bg-elevated/40">
                <span class="text-xs text-muted font-mono">application/json</span>
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  :icon="copiedRawJson ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
                  @click="copyRawJson"
                >
                  {{ copiedRawJson ? 'Copied' : 'Copy JSON' }}
                </UButton>
              </div>
              <pre class="max-h-72 overflow-auto p-3 text-xs font-mono leading-relaxed text-default bg-elevated/70"><code>{{ rawPayloadJson }}</code></pre>
            </div>
          </template>
        </UCollapsible>
      </div>
    </template>

    <template #footer>
      <template v-if="confirmingDelete">
        <span class="text-sm text-muted mr-auto">Delete this message permanently?</span>
        <div class="flex items-center gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            @click="confirmingDelete = false"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            variant="solid"
            size="sm"
            icon="i-heroicons-trash"
            @click="confirmDelete"
          >
            Confirm delete
          </UButton>
        </div>
      </template>
      <template v-else>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          :icon="copied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
          @click="copyMessage"
        >
          {{ copied ? 'Copied' : 'Copy' }}
        </UButton>
        <UButton
          color="error"
          variant="ghost"
          size="sm"
          icon="i-heroicons-trash"
          @click="confirmingDelete = true"
        >
          Delete
        </UButton>
      </template>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { Action, MessageResponse, RichMetadata } from '~/utils/api';
import { getTopicIcon, getTopicColor } from '~/utils/topicIcons';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  message: MessageResponse;
  modelValue: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  delete: [id: string];
}>();

const toast = useToast();

const isOpen = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value),
});

const failedImages = ref<Set<string>>(new Set());
const runningActionIndex = ref<number | null>(null);
const confirmingDelete = ref(false);
const copied = ref(false);
const rawPayloadOpen = ref(false);
const copiedRawJson = ref(false);
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;
let copyRawJsonResetTimer: ReturnType<typeof setTimeout> | undefined;

const clearCopiedState = () => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = undefined;
  }
  copied.value = false;
};

const clearCopiedRawJsonState = () => {
  if (copyRawJsonResetTimer) {
    clearTimeout(copyRawJsonResetTimer);
    copyRawJsonResetTimer = undefined;
  }
  copiedRawJson.value = false;
};

watch(() => props.message.id, () => {
  failedImages.value = new Set();
  runningActionIndex.value = null;
  confirmingDelete.value = false;
  rawPayloadOpen.value = false;
  clearCopiedState();
  clearCopiedRawJsonState();
});

watch(() => props.modelValue, (open) => {
  if (!open) {
    confirmingDelete.value = false;
    rawPayloadOpen.value = false;
    clearCopiedState();
    clearCopiedRawJsonState();
  }
});

onUnmounted(() => {
  clearCopiedState();
  clearCopiedRawJsonState();
});

const modalUi = computed(() => ({
  content: 'max-w-2xl',
  header: ['shrink-0 relative items-start gap-3 p-4 sm:px-6 border-t-2', getPriorityBorderClass(props.message.priority)].join(' '),
  wrapper: 'min-w-0 flex-1 pr-9',
  title: 'text-base font-semibold text-highlighted',
  description: 'mt-1 text-sm text-muted',
  body: 'flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5',
  footer: 'shrink-0 flex flex-wrap items-center justify-between gap-2 p-4 sm:px-6 bg-elevated/40',
}));

const copyMessage = async () => {
  try {
    await navigator.clipboard.writeText(props.message.message);
    clearCopiedState();
    copied.value = true;
    copyResetTimer = setTimeout(() => {
      copied.value = false;
      copyResetTimer = undefined;
    }, 2000);
    toast.add({
      title: 'Message copied',
      color: 'success',
    });
  }
  catch {
    toast.add({
      title: 'Failed to copy message',
      description: 'Clipboard is unavailable in this browser context',
      color: 'error',
    });
  }
};

const rawPayloadJson = computed(() => {
  const raw = props.message.metadata?.rawPayload;
  if (!raw || typeof raw !== 'object') return '';
  return JSON.stringify(raw, null, 2);
});

const rawPayloadKeyCount = computed(() => {
  const raw = props.message.metadata?.rawPayload;
  if (!raw || typeof raw !== 'object') return 0;
  return Object.keys(raw).length;
});

const copyRawJson = async () => {
  if (!rawPayloadJson.value) return;
  try {
    await navigator.clipboard.writeText(rawPayloadJson.value);
    clearCopiedRawJsonState();
    copiedRawJson.value = true;
    copyRawJsonResetTimer = setTimeout(() => {
      copiedRawJson.value = false;
      copyRawJsonResetTimer = undefined;
    }, 2000);
    toast.add({
      title: 'Raw JSON copied',
      color: 'success',
    });
  }
  catch {
    toast.add({
      title: 'Failed to copy JSON',
      description: 'Clipboard is unavailable in this browser context',
      color: 'error',
    });
  }
};

const confirmDelete = () => {
  confirmingDelete.value = false;
  emit('delete', props.message.id);
};

const hasRichMetadata = computed(() => {
  const metadata = props.message.metadata;
  if (!metadata) return false;
  return Object.keys(metadata).some(key => key !== 'rawPayload');
});

const metadataSectionTitle = computed(() => {
  const m = props.message.metadata;
  if (!m) return 'Media Info';

  const hasMedia = Boolean(
    m.seriesName
    || m.movieTitle
    || m.quality
    || m.indexer
    || m.releaseGroup
    || m.categories?.length
    || m.indexerFlags?.length
    || m.genres?.length,
  );
  if (hasMedia) return 'Media Info';

  const hasBook = Boolean(m.bookTitle || m.author || m.format || m.contentType);
  if (hasBook) return 'Book Info';

  const hasBackup = Boolean(
    m.volume
    || m.repository
    || m.schedule
    || m.snapshotId
    || m.jobId
    || m.backupPhase
    || m.databaseName
    || m.agent
    || m.duration
    || m.filesProcessed,
  );
  if (hasBackup) return 'Backup Info';

  const hasEvent = Boolean(m.eventName || m.level || m.status || m.actor || m.target);
  if (hasEvent) return 'Event Info';

  return 'Media Info';
});

const formattedEpisodeNumber = computed(() => {
  const season = props.message.metadata?.seasonNumber;
  const episode = props.message.metadata?.episodeNumber;
  if (season && episode) return `S${season}E${episode}`;
  if (season) return `S${season}`;
  if (episode) return `E${episode}`;
  return '';
});

const formattedVersionChange = computed(() => {
  const prev = props.message.metadata?.previousVersion;
  const next = props.message.metadata?.newVersion;
  if (prev && next) return `${prev} → ${next}`;
  return next ?? prev ?? '';
});

const formattedPublishDate = computed(() => {
  const raw = props.message.metadata?.publishDate;
  if (!raw) return '';
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleString();
});

// Extract images from message content and metadata
const extractedImages = computed(() => {
  const images: string[] = [];
  const metadata: RichMetadata = props.message.metadata ?? {};

  if (props.message.icon) {
    images.push(props.message.icon);
  }

  const metadataImageFields = [
    metadata.poster,
    metadata.fanart,
    metadata.banner,
    metadata.thumbnail,
    metadata.image,
    metadata.posterUrl,
    metadata.fanartUrl,
  ];
  for (const url of metadataImageFields) {
    if (url && !images.includes(url)) {
      images.push(url);
    }
  }

  const imageUrlRegex = /(https?:\/\/[^\s"'<>()]+\.(jpg|jpeg|png|gif|webp|svg)([?\S]*)?)/gi;
  const matches = props.message.message?.match(imageUrlRegex) ?? [];
  for (const match of matches) {
    if (!images.includes(match)) {
      images.push(match);
    }
  }

  return images
    .filter(url => !failedImages.value.has(url))
    .slice(0, 10);
});

// Extract external links from metadata (IMDb, TMDb, TVDb, Trakt)
const extractedLinks = computed(() => {
  const links: { label: string; url: string }[] = [];
  const metadata: RichMetadata = props.message.metadata ?? {};

  const rawImdb = metadata.imdbId ?? metadata.imdb;
  if (rawImdb) {
    const imdbId = rawImdb.trim().replace(/^tt/, '');
    if (imdbId && !imdbId.startsWith('http')) {
      links.push({ label: 'IMDb', url: `https://www.imdb.com/title/tt${imdbId}/` });
    }
  }

  const rawTmdb = metadata.tmdbId ?? metadata.tmdb;
  if (rawTmdb) {
    const tmdbId = rawTmdb.trim().replace(/^\D+/g, '');
    if (tmdbId && !tmdbId.startsWith('http')) {
      links.push({ label: 'TMDb', url: `https://www.themoviedb.org/movie/${tmdbId}` });
    }
  }

  const rawTvdb = metadata.tvdbId ?? metadata.tvdb;
  if (rawTvdb) {
    const tvdbId = rawTvdb.trim().replace(/^\D+/g, '');
    if (tvdbId && !tvdbId.startsWith('http')) {
      links.push({ label: 'TVDb', url: `https://thetvdb.com/?tab=series&id=${tvdbId}` });
    }
  }

  const rawTrakt = metadata.traktId ?? metadata.trakt;
  if (rawTrakt) {
    const traktId = rawTrakt.trim();
    if (traktId && !traktId.startsWith('http')) {
      links.push({ label: 'Trakt', url: `https://trakt.tv/movies/${traktId}` });
    }
  }

  if (metadata.wikiUrl) {
    links.push({ label: 'Wiki', url: metadata.wikiUrl });
  }

  return links;
});

const handleImageError = (url: string) => {
  const next = new Set(failedImages.value);
  next.add(url);
  failedImages.value = next;
};

const runHttpAction = async (action: Action, idx: number) => {
  if (!action.url) return;
  runningActionIndex.value = idx;
  try {
    const response = await fetch(action.url, {
      method: action.method ?? 'POST',
      headers: action.headers,
      body: action.body,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    toast.add({
      title: `${action.label} completed`,
      color: 'success',
    });
  }
  catch (err) {
    toast.add({
      title: `${action.label} failed`,
      description: err instanceof Error ? err.message : 'Request failed',
      color: 'error',
    });
  }
  finally {
    runningActionIndex.value = null;
  }
};

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

type PriorityBadgeColor = 'neutral' | 'info' | 'success' | 'warning' | 'error';

const getPriorityLabel = (priority: number) => {
  return { 1: 'Min', 2: 'Low', 3: 'Default', 4: 'High', 5: 'Urgent' }[priority] ?? 'Default';
};

const getPriorityBadgeColor = (priority: number): PriorityBadgeColor => {
  return ({ 1: 'neutral', 2: 'info', 3: 'success', 4: 'warning', 5: 'error' } as Record<number, PriorityBadgeColor>)[priority] ?? 'success';
};

const getPriorityBorderClass = (priority: number) => {
  return {
    1: 'border-t-accented',
    2: 'border-t-info',
    3: 'border-t-success',
    4: 'border-t-warning',
    5: 'border-t-error',
  }[priority] ?? 'border-t-success';
};
</script>
