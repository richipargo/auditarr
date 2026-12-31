<template>
  <UModal v-model:open="isOpen" :ui="modalUi">
    <template #title>
      <span class="flex flex-wrap items-center gap-2 mb-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 border border-default bg-muted/60 hover:border-accented px-2 py-0.5 font-mono text-xs text-highlighted cursor-pointer transition-colors"
          :title="`Filter by topic: ${message.topic}`"
          @click="emit('filter-topic', message.topic)"
        >
          <UIcon
            :name="getTopicIcon(message.topic)"
            class="w-3.5 h-3.5 text-muted flex-shrink-0"
          />
          <span>{{ message.topic }}</span>
        </button>
        <UBadge
          v-if="message.priority !== 3"
          :color="getPriorityBadgeColor(message.priority)"
          variant="outline"
          size="xs"
        >
          {{ getPriorityLabel(message.priority) }}
        </UBadge>
        <span
          v-if="message.acknowledgedAt"
          class="border border-default bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted"
          :title="`Acknowledged ${new Date(message.acknowledgedAt).toLocaleString()}`"
        >
          ACK
        </span>
      </span>
      <span class="block text-base sm:text-lg font-semibold text-highlighted leading-snug break-words">
        {{ message.title || 'Untitled Message' }}
      </span>
    </template>

    <template #description>
      {{ formatRelativeTime(message.time, nowMs) }}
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
      <!-- Poster hero layout when poster metadata is present -->
      <div v-if="heroPoster" class="grid grid-cols-[5rem_1fr] sm:grid-cols-[8rem_1fr] gap-3 sm:gap-4 items-start">
        <a
          :href="heroPoster"
          target="_blank"
          rel="noopener noreferrer"
          :class="heroChips.length > 0 ? 'sm:row-span-2' : ''"
          class="block border border-default overflow-hidden transition-colors hover:border-accented"
        >
          <img
            :src="heroPoster"
            :alt="message.title || 'Notification poster'"
            loading="lazy"
            class="w-20 sm:w-32 aspect-[2/3] object-cover"
            @error="handleImageError(heroPoster)"
          >
        </a>
        <div v-if="heroChips.length > 0" class="min-w-0 flex flex-wrap gap-1.5 self-start">
          <span
            v-for="chip in heroChips"
            :key="chip"
            class="border border-default bg-muted/50 px-2 py-0.5 font-mono text-xs text-default"
          >
            {{ chip }}
          </span>
        </div>
        <div
          :class="heroChips.length > 0 ? 'col-span-2 sm:col-span-1 sm:col-start-2' : 'col-span-1'"
          class="min-w-0 border border-default bg-muted/50 p-3.5 sm:p-4"
        >
          <p class="text-sm leading-relaxed text-default whitespace-pre-wrap break-words">
            {{ message.message }}
          </p>
        </div>
      </div>

      <!-- Standard message body -->
      <div v-else class="border border-default bg-muted/50 p-3.5 sm:p-4">
        <p class="text-sm leading-relaxed text-default whitespace-pre-wrap break-words">
          {{ message.message }}
        </p>
      </div>

      <!-- Images (excluding hero poster) -->
      <div v-if="galleryImages.length > 0" class="border-t border-default pt-4">
        <h4 class="swiss-label mb-3">
          Images
        </h4>
        <div class="flex flex-wrap gap-3">
          <a
            v-for="img in galleryImages"
            :key="img"
            :href="img"
            target="_blank"
            rel="noopener noreferrer"
            class="block border border-default overflow-hidden transition-colors hover:border-accented"
          >
            <img
              :src="img"
              :alt="message.title || 'Notification image'"
              loading="lazy"
              class="max-w-full sm:max-w-48 max-h-48 object-contain"
              @error="handleImageError(img)"
            >
          </a>
        </div>
      </div>

      <!-- External Links -->
      <div v-if="extractedLinks.length > 0" class="border-t border-default pt-4">
        <h4 class="swiss-label mb-3">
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

      <!-- Tags (clickable to filter) -->
      <div v-if="message.tags?.length" class="border-t border-default pt-4">
        <h4 class="swiss-label mb-3">
          Tags
        </h4>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="tag in message.tags"
            :key="tag"
            type="button"
            class="inline-flex border border-default bg-muted/50 hover:border-accented px-2 py-0.5 font-mono text-xs text-default hover:text-highlighted cursor-pointer transition-colors"
            :title="`Filter by tag: ${tag}`"
            @click="emit('filter-tag', tag)"
          >
            {{ tag }}
          </button>
        </div>
      </div>

      <!-- Metadata -->
      <div class="border-t border-default pt-4">
        <h4 class="swiss-label mb-3">
          Details
        </h4>
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Message ID</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.id }}
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Priority</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ getPriorityLabel(message.priority) }} ({{ message.priority }}/5)
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Topic</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.topic }}
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Sent</dt>
            <dd class="font-mono text-xs text-highlighted mt-0.5 tabular-nums">
              {{ new Date(message.time).toLocaleString() }}
            </dd>
          </div>
          <div v-if="message.acknowledgedAt" class="min-w-0 sm:col-span-2">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Acknowledged</dt>
            <dd class="font-mono text-xs text-highlighted mt-0.5 tabular-nums">
              {{ new Date(message.acknowledgedAt).toLocaleString() }}
            </dd>
          </div>
        </dl>
      </div>

      <!-- Rich Metadata (Radarr/Sonarr/Prowlarr/Zerobyte/Portabase/Shelfmark) -->
      <div
        v-if="hasRichMetadata"
        class="border-t border-default pt-4"
      >
        <h4 class="swiss-label mb-3">
          {{ metadataSectionTitle }}
        </h4>
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div v-if="message.metadata?.quality" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Quality</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.quality }}
            </dd>
          </div>

          <div v-if="message.metadata?.size" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Size</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.size }}
            </dd>
          </div>

          <div v-if="message.metadata?.releaseGroup" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Release Group</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.releaseGroup }}
            </dd>
          </div>

          <div v-if="message.metadata?.indexer" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Indexer</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.indexer }}
            </dd>
          </div>

          <div v-if="message.metadata?.downloadClient" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Download Client</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.downloadClient }}
            </dd>
          </div>

          <div v-if="message.metadata?.source" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Source</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.source }}
            </dd>
          </div>

          <div v-if="message.metadata?.seriesName" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Series</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.seriesName }}
            </dd>
          </div>

          <div v-if="message.metadata?.episodeTitle" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Episode</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.episodeTitle }}
            </dd>
          </div>

          <div v-if="formattedEpisodeNumber" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Episode #</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ formattedEpisodeNumber }}
            </dd>
          </div>

          <div v-if="message.metadata?.movieTitle" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Movie</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.movieTitle }}
            </dd>
          </div>

          <div v-if="message.metadata?.movieYear" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Year</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.movieYear }}
            </dd>
          </div>

          <div v-if="message.metadata?.customFormatScore !== undefined" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">CF Score</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.customFormatScore }}
            </dd>
          </div>

          <div v-if="message.metadata?.fileName" class="min-w-0 sm:col-span-2">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">File Name</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.fileName }}
            </dd>
          </div>

          <div v-if="message.metadata?.categories?.length" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Categories</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.categories.join(', ') }}
            </dd>
          </div>

          <div v-if="message.metadata?.indexerFlags?.length" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Indexer Flags</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.indexerFlags.join(', ') }}
            </dd>
          </div>

          <div v-if="message.metadata?.genres?.length" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Genres</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.genres.join(', ') }}
            </dd>
          </div>

          <div v-if="message.metadata?.grabTrigger" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Trigger</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.grabTrigger }}
            </dd>
          </div>

          <div v-if="message.metadata?.host" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Host</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.host }}
            </dd>
          </div>

          <div v-if="message.metadata?.healthType" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Health Check</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.healthType }}
            </dd>
          </div>

          <div v-if="formattedVersionChange" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Version</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ formattedVersionChange }}
            </dd>
          </div>

          <div v-if="formattedPublishDate" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Published</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ formattedPublishDate }}
            </dd>
          </div>

          <div v-if="message.metadata?.filePath" class="min-w-0 sm:col-span-2">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Path</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.filePath }}
            </dd>
          </div>

          <div v-if="message.metadata?.eventName" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Event</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.eventName }}
            </dd>
          </div>

          <div v-if="message.metadata?.level" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Level</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.level }}
            </dd>
          </div>

          <div v-if="message.metadata?.status" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Status</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.status }}
            </dd>
          </div>

          <div v-if="message.metadata?.backupPhase" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Phase</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.backupPhase }}
            </dd>
          </div>

          <div v-if="message.metadata?.volume" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Volume</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.volume }}
            </dd>
          </div>

          <div v-if="message.metadata?.repository" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Repository</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.repository }}
            </dd>
          </div>

          <div v-if="message.metadata?.schedule" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Schedule</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.schedule }}
            </dd>
          </div>

          <div v-if="message.metadata?.databaseName" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Database</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.databaseName }}
            </dd>
          </div>

          <div v-if="message.metadata?.agent" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Agent</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.agent }}
            </dd>
          </div>

          <div v-if="message.metadata?.duration" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Duration</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.duration }}
            </dd>
          </div>

          <div v-if="message.metadata?.filesProcessed" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Files Processed</dt>
            <dd class="text-sm text-highlighted mt-0.5">
              {{ message.metadata.filesProcessed }}
            </dd>
          </div>

          <div v-if="message.metadata?.snapshotId" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Snapshot</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.snapshotId }}
            </dd>
          </div>

          <div v-if="message.metadata?.jobId" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Job ID</dt>
            <dd class="font-mono text-sm text-highlighted mt-0.5 break-all">
              {{ message.metadata.jobId }}
            </dd>
          </div>

          <div v-if="message.metadata?.actor" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Actor</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.actor }}
            </dd>
          </div>

          <div v-if="message.metadata?.target" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Target</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.target }}
            </dd>
          </div>

          <div v-if="message.metadata?.bookTitle" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Book</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.bookTitle }}
            </dd>
          </div>

          <div v-if="message.metadata?.author" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Author</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.author }}
            </dd>
          </div>

          <div v-if="message.metadata?.format" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Format</dt>
            <dd class="text-sm text-highlighted mt-0.5 break-words">
              {{ message.metadata.format }}
            </dd>
          </div>

          <div v-if="message.metadata?.contentType" class="min-w-0">
            <dt class="font-mono text-[11px] uppercase tracking-[0.06em] text-dimmed">Content Type</dt>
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
        <h4 class="swiss-label mb-3">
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
            <span class="flex items-center gap-2 swiss-label">
              <UIcon name="i-heroicons-code-bracket" class="w-3.5 h-3.5 flex-shrink-0" />
              Raw JSON Payload
            </span>
            <span class="flex items-center gap-2">
              <span class="border border-default bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted tabular-nums">
                {{ rawPayloadKeyCount }} {{ rawPayloadKeyCount === 1 ? 'key' : 'keys' }}
              </span>
              <UIcon
                name="i-heroicons-chevron-down"
                class="w-4 h-4 text-dimmed transition-transform duration-200"
                :class="{ 'rotate-180': rawPayloadOpen }"
              />
            </span>
          </UButton>

          <template #content>
            <div class="mt-2 border border-default overflow-hidden">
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
        <span class="text-sm text-muted w-full sm:w-auto sm:mr-auto">Delete this message permanently?</span>
        <div class="flex items-center justify-end gap-2 w-full sm:w-auto">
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
        <div class="flex items-center gap-1">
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
            v-if="canAcknowledge"
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-heroicons-check-circle"
            @click="emit('acknowledge', message.id, !message.acknowledgedAt)"
          >
            {{ message.acknowledgedAt ? 'Unacknowledge' : 'Acknowledge' }}
          </UButton>
        </div>

        <div v-if="hasPrevious || hasNext" class="flex items-center gap-1.5">
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-heroicons-chevron-left"
            aria-label="Previous message"
            :disabled="!hasPrevious"
            @click="emit('previous')"
          />
          <span v-if="positionLabel" class="text-xs text-muted font-mono px-1">
            {{ positionLabel }}
          </span>
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-heroicons-chevron-right"
            aria-label="Next message"
            :disabled="!hasNext"
            @click="emit('next')"
          />
        </div>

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
import { formatRelativeTime } from '~/utils/formatTime';
import { getTopicIcon } from '~/utils/topicIcons';

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{
  message: MessageResponse;
  modelValue: boolean;
  hasPrevious?: boolean;
  hasNext?: boolean;
  positionLabel?: string;
  nowMs?: number;
}>(), {
  hasPrevious: false,
  hasNext: false,
  positionLabel: undefined,
  nowMs: undefined,
});

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  delete: [id: string];
  acknowledge: [id: string, acknowledged: boolean];
  previous: [];
  next: [];
  'filter-topic': [topic: string];
  'filter-tag': [tag: string];
}>();

const toast = useToast();

const isOpen = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value),
});

const canAcknowledge = computed(() => props.message.priority >= 4);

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

const handleKeydown = (event: KeyboardEvent) => {
  if (!props.modelValue) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target) {
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return;
    }
  }
  if ((event.key === 'ArrowLeft' || event.key === 'k') && props.hasPrevious) {
    event.preventDefault();
    emit('previous');
  }
  else if ((event.key === 'ArrowRight' || event.key === 'j') && props.hasNext) {
    event.preventDefault();
    emit('next');
  }
};

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
  }
});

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
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
});

const modalUi = computed(() => ({
  content: 'max-w-2xl w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)]',
  header: ['shrink-0 relative items-start gap-3 p-3.5 sm:px-6 sm:py-4 border-t-2', getPriorityBorderClass(props.message.priority)].join(' '),
  wrapper: 'min-w-0 flex-1 pr-9',
  title: 'text-base font-semibold text-highlighted',
  description: 'mt-1 text-sm text-muted',
  body: 'flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-6 space-y-4 sm:space-y-5',
  footer: 'shrink-0 flex flex-wrap items-center justify-between gap-2 p-3 sm:px-6 sm:py-3.5 bg-muted/40 border-t border-default',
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

const heroPoster = computed(() => {
  const metadata = props.message.metadata;
  if (!metadata) return '';
  const candidates = [metadata.poster, metadata.posterUrl];
  for (const url of candidates) {
    if (url && !failedImages.value.has(url)) {
      return url;
    }
  }
  return '';
});

const heroChips = computed(() => {
  const m = props.message.metadata;
  if (!m) return [];
  const chips: string[] = [];
  if (m.movieYear) chips.push(m.movieYear);
  else if (formattedEpisodeNumber.value) chips.push(formattedEpisodeNumber.value);
  if (m.quality) chips.push(m.quality);
  if (m.size) chips.push(m.size);
  if (m.releaseGroup) chips.push(m.releaseGroup);
  if (m.indexer) chips.push(m.indexer);
  return chips;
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

const galleryImages = computed(() => {
  if (!heroPoster.value) return extractedImages.value;
  return extractedImages.value.filter(url => url !== heroPoster.value);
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
