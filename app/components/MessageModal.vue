<template>
  <UModal v-model:open="isOpen" class="w-full max-w-2xl">
    <template #content>
      <UCard class="p-0 overflow-hidden">
        <!-- Header -->
        <template #header>
          <div class="flex items-start justify-between gap-4">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-3 mb-2">
                <UIcon
                  :name="getTopicIcon(message.topic)"
                  class="w-6 h-6 text-dimmed flex-shrink-0"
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
              </div>
              <h3 class="text-lg font-semibold text-highlighted truncate">
                {{ message.title || 'Untitled Message' }}
              </h3>
              <p class="text-sm text-muted mt-1">
                {{ formatDate(message.time) }}
              </p>
            </div>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-heroicons-x-mark"
              aria-label="Close modal"
              class="flex-shrink-0"
              @click="isOpen = false"
            />
          </div>
        </template>

        <!-- Priority indicator -->
        <div
          :class="[getPriorityColor(message.priority), 'h-0.5']"
        />

        <!-- Content -->
        <div class="p-6 space-y-6">
          <!-- Message -->
          <div class="prose dark:prose-invert max-w-none text-base">
            <p class="text-default whitespace-pre-wrap">
              {{ message.message }}
            </p>
          </div>

          <!-- Images -->
          <div v-if="extractedImages.length > 0" class="border-t border-muted pt-4">
            <h4 class="text-sm font-semibold text-dimmed uppercase tracking-wider mb-3">
              Images
            </h4>
            <div class="flex flex-wrap gap-4">
              <img
                v-for="img in extractedImages"
                :key="img"
                :src="img"
                :alt="message.title || 'Notification image'"
                class="max-w-48 max-h-48 rounded-lg border border-muted object-contain"
                @error="handleImageError(img)"
              >
            </div>
          </div>

          <!-- External Links -->
          <div v-if="extractedLinks.length > 0" class="border-t border-muted pt-4">
            <h4 class="text-sm font-semibold text-dimmed uppercase tracking-wider mb-3">
              Links
            </h4>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="(link, idx) in extractedLinks"
                :key="idx"
                :to="link.url"
                target="_blank"
                variant="outline"
                size="sm"
                icon="i-heroicons-arrow-top-right-on-square"
              >
                {{ link.label }}
              </UButton>
            </div>
          </div>

          <!-- Tags -->
          <div v-if="message.tags?.length" class="border-t border-muted pt-4">
            <h4 class="text-sm font-semibold text-dimmed uppercase tracking-wider mb-3">
              Tags
            </h4>
            <div class="flex flex-wrap gap-2">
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
          <div class="border-t border-muted pt-4">
            <h4 class="text-sm font-semibold text-dimmed uppercase tracking-wider mb-3">
              Details
            </h4>
            <dl class="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt class="text-sm text-muted">Message ID</dt>
                <dd class="font-mono text-sm text-highlighted mt-1 truncate">
                  {{ message.id }}
                </dd>
              </div>
              <div>
                <dt class="text-sm text-muted">Priority</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ getPriorityLabel(message.priority) }} ({{ message.priority }}/5)
                </dd>
              </div>
              <div>
                <dt class="text-sm text-muted">Topic</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.topic }}
                </dd>
              </div>
              <div>
                <dt class="text-sm text-muted">Sent</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ new Date(message.time).toLocaleString() }}
                </dd>
              </div>
            </dl>
          </div>

          <!-- Rich Metadata (Radarr/Sonarr/Prowlarr/Zerobyte/Portabase) -->
          <div
            v-if="hasRichMetadata"
            class="border-t border-muted pt-4"
          >
            <h4 class="text-sm font-semibold text-dimmed uppercase tracking-wider mb-3">
              {{ metadataSectionTitle }}
            </h4>
            <dl class="grid grid-cols-2 gap-4 text-sm">
              <div v-if="message.metadata?.quality">
                <dt class="text-muted">Quality</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.quality }}
                </dd>
              </div>

              <div v-if="message.metadata?.size">
                <dt class="text-muted">Size</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.size }}
                </dd>
              </div>

              <div v-if="message.metadata?.releaseGroup">
                <dt class="text-muted">Release Group</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.releaseGroup }}
                </dd>
              </div>

              <div v-if="message.metadata?.indexer">
                <dt class="text-muted">Indexer</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.indexer }}
                </dd>
              </div>

              <div v-if="message.metadata?.downloadClient">
                <dt class="text-muted">Download Client</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.downloadClient }}
                </dd>
              </div>

              <div v-if="message.metadata?.source">
                <dt class="text-muted">Source</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.source }}
                </dd>
              </div>

              <div v-if="message.metadata?.seriesName">
                <dt class="text-muted">Series</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.seriesName }}
                </dd>
              </div>

              <div v-if="message.metadata?.episodeTitle">
                <dt class="text-muted">Episode</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.episodeTitle }}
                </dd>
              </div>

              <div v-if="formattedEpisodeNumber">
                <dt class="text-muted">Episode #</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ formattedEpisodeNumber }}
                </dd>
              </div>

              <div v-if="message.metadata?.movieTitle">
                <dt class="text-muted">Movie</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.movieTitle }}
                </dd>
              </div>

              <div v-if="message.metadata?.movieYear">
                <dt class="text-muted">Year</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.movieYear }}
                </dd>
              </div>

              <div v-if="message.metadata?.customFormatScore !== undefined">
                <dt class="text-muted">CF Score</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.customFormatScore }}
                </dd>
              </div>

              <div v-if="message.metadata?.fileName">
                <dt class="text-muted">File Name</dt>
                <dd class="font-mono text-sm text-highlighted mt-1 truncate">
                  {{ message.metadata.fileName }}
                </dd>
              </div>

              <div v-if="message.metadata?.categories?.length">
                <dt class="text-muted">Categories</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.categories.join(', ') }}
                </dd>
              </div>

              <div v-if="message.metadata?.indexerFlags?.length">
                <dt class="text-muted">Indexer Flags</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.indexerFlags.join(', ') }}
                </dd>
              </div>

              <div v-if="message.metadata?.genres?.length">
                <dt class="text-muted">Genres</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.genres.join(', ') }}
                </dd>
              </div>

              <div v-if="message.metadata?.grabTrigger">
                <dt class="text-muted">Trigger</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.grabTrigger }}
                </dd>
              </div>

              <div v-if="message.metadata?.host">
                <dt class="text-muted">Host</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.host }}
                </dd>
              </div>

              <div v-if="message.metadata?.healthType">
                <dt class="text-muted">Health Check</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.healthType }}
                </dd>
              </div>

              <div v-if="formattedVersionChange">
                <dt class="text-muted">Version</dt>
                <dd class="font-mono text-sm text-highlighted mt-1">
                  {{ formattedVersionChange }}
                </dd>
              </div>

              <div v-if="formattedPublishDate">
                <dt class="text-muted">Published</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ formattedPublishDate }}
                </dd>
              </div>

              <div v-if="message.metadata?.filePath">
                <dt class="text-muted">Path</dt>
                <dd class="font-mono text-sm text-highlighted mt-1 truncate">
                  {{ message.metadata.filePath }}
                </dd>
              </div>

              <div v-if="message.metadata?.eventName">
                <dt class="text-muted">Event</dt>
                <dd class="font-mono text-sm text-highlighted mt-1">
                  {{ message.metadata.eventName }}
                </dd>
              </div>

              <div v-if="message.metadata?.level">
                <dt class="text-muted">Level</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.level }}
                </dd>
              </div>

              <div v-if="message.metadata?.status">
                <dt class="text-muted">Status</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.status }}
                </dd>
              </div>

              <div v-if="message.metadata?.backupPhase">
                <dt class="text-muted">Phase</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.backupPhase }}
                </dd>
              </div>

              <div v-if="message.metadata?.volume">
                <dt class="text-muted">Volume</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.volume }}
                </dd>
              </div>

              <div v-if="message.metadata?.repository">
                <dt class="text-muted">Repository</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.repository }}
                </dd>
              </div>

              <div v-if="message.metadata?.schedule">
                <dt class="text-muted">Schedule</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.schedule }}
                </dd>
              </div>

              <div v-if="message.metadata?.databaseName">
                <dt class="text-muted">Database</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.databaseName }}
                </dd>
              </div>

              <div v-if="message.metadata?.agent">
                <dt class="text-muted">Agent</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.agent }}
                </dd>
              </div>

              <div v-if="message.metadata?.duration">
                <dt class="text-muted">Duration</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.duration }}
                </dd>
              </div>

              <div v-if="message.metadata?.filesProcessed">
                <dt class="text-muted">Files Processed</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.filesProcessed }}
                </dd>
              </div>

              <div v-if="message.metadata?.snapshotId">
                <dt class="text-muted">Snapshot</dt>
                <dd class="font-mono text-sm text-highlighted mt-1 truncate">
                  {{ message.metadata.snapshotId }}
                </dd>
              </div>

              <div v-if="message.metadata?.jobId">
                <dt class="text-muted">Job ID</dt>
                <dd class="font-mono text-sm text-highlighted mt-1 truncate">
                  {{ message.metadata.jobId }}
                </dd>
              </div>

              <div v-if="message.metadata?.actor">
                <dt class="text-muted">Actor</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.actor }}
                </dd>
              </div>

              <div v-if="message.metadata?.target">
                <dt class="text-muted">Target</dt>
                <dd class="text-sm text-highlighted mt-1">
                  {{ message.metadata.target }}
                </dd>
              </div>
            </dl>
          </div>

          <!-- Actions -->
          <div
            v-if="message.click || message.actions?.length"
            class="border-t border-muted pt-4"
          >
            <h4 class="text-sm font-semibold text-dimmed uppercase tracking-wider mb-3">
              Actions
            </h4>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-if="message.click"
                :to="message.click"
                target="_blank"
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
        </div>
        <!-- Footer -->
        <template #footer>
          <div class="flex items-center justify-end gap-2">
            <template v-if="confirmingDelete">
              <span class="text-sm text-muted mr-auto">Delete this message permanently?</span>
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
            </template>
            <UButton
              v-else
              color="error"
              variant="ghost"
              size="sm"
              icon="i-heroicons-trash"
              @click="confirmingDelete = true"
            >
              Delete
            </UButton>
          </div>
        </template>
      </UCard>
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

watch(() => props.message.id, () => {
  failedImages.value = new Set();
  runningActionIndex.value = null;
  confirmingDelete.value = false;
});

watch(() => props.modelValue, (open) => {
  if (!open) {
    confirmingDelete.value = false;
  }
});

const confirmDelete = () => {
  confirmingDelete.value = false;
  emit('delete', props.message.id);
};

const hasRichMetadata = computed(() => {
  const metadata = props.message.metadata;
  return Boolean(metadata && Object.keys(metadata).length > 0);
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

const getPriorityColor = (priority: number) => {
  return {
    1: 'bg-neutral-400',
    2: 'bg-info',
    3: 'bg-success',
    4: 'bg-warning',
    5: 'bg-error',
  }[priority] ?? 'bg-success';
};
</script>
