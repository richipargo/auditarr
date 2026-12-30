<template>
  <UContainer class="py-5 sm:py-6 space-y-5">
    <!-- Top Control Strip -->
    <div class="border-b border-default pb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <p class="swiss-label">
          Telemetry / Overview
        </p>
        <h1 class="text-xl font-semibold text-highlighted tracking-tight mt-1">
          Dashboard
        </h1>
        <p class="font-mono text-xs text-muted mt-1 tabular-nums">
          <template v-if="stats && stats.summary.totalAllTime > 0">
            {{ stats.summary.totalInRange.toLocaleString() }}
            {{ stats.summary.totalInRange === 1 ? 'event' : 'events' }}
            &middot; {{ stats.summary.activeTopics }}
            {{ stats.summary.activeTopics === 1 ? 'topic' : 'topics' }}
            &middot; {{ rangeShortSubtitle }}
          </template>
          <template v-else>
            Event breakdown &amp; live activity
          </template>
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <!-- Sharp bordered time range switcher -->
        <div
          class="inline-flex items-center border border-default bg-muted/40 divide-x divide-default"
          role="group"
          aria-label="Time range"
        >
          <button
            v-for="opt in rangeOptions"
            :key="opt.value"
            type="button"
            class="px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer"
            :class="range === opt.value
              ? 'bg-inverted text-inverted font-medium'
              : 'text-muted hover:text-highlighted hover:bg-elevated/60'"
            @click="selectRange(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>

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
          aria-label="Refresh dashboard"
          title="Refresh (shortcut: r)"
          @click="manualRefresh"
        >
          <span class="hidden sm:inline font-mono text-xs">Refresh</span>
        </UButton>

        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-plug"
          @click="isSetupOpen = true"
        >
          <span class="font-mono text-xs">Setup</span>
        </UButton>

        <UButton
          to="/messages"
          color="neutral"
          variant="solid"
          size="sm"
          icon="i-heroicons-inbox"
        >
          <span class="font-mono text-xs">Messages</span>
        </UButton>
      </div>
    </div>

    <!-- Error state -->
    <UAlert
      v-if="error"
      color="error"
      variant="outline"
      icon="i-heroicons-exclamation-circle"
      title="Failed to load dashboard"
      :description="error.message"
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
            @click="manualRefresh"
          >
            Retry
          </UButton>
        </div>
      </template>
    </UAlert>

    <!-- Initial loading skeleton matching hairline ledger layout -->
    <template v-if="!stats && !error">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-px bg-(--ui-border) border border-default">
        <div
          v-for="i in 4"
          :key="`kpi-skeleton-${i}`"
          class="bg-default p-4 space-y-2.5"
        >
          <USkeleton class="h-3 w-20" />
          <USkeleton class="h-8 w-16" />
          <USkeleton class="h-3 w-28" />
        </div>
      </div>

      <div class="border border-default bg-default">
        <div class="px-4 py-3 border-b border-default flex items-center justify-between">
          <USkeleton class="h-3.5 w-32" />
          <USkeleton class="h-3 w-40" />
        </div>
        <div class="p-4">
          <USkeleton class="h-40 sm:h-48 w-full" />
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-px bg-(--ui-border) border border-default">
        <div class="lg:col-span-7 bg-default p-4 space-y-3">
          <USkeleton class="h-3.5 w-36" />
          <USkeleton v-for="i in 5" :key="`topic-sk-${i}`" class="h-8 w-full" />
        </div>
        <div class="lg:col-span-5 bg-default p-4 space-y-3">
          <USkeleton class="h-3.5 w-36" />
          <USkeleton v-for="i in 5" :key="`prio-sk-${i}`" class="h-6 w-full" />
        </div>
      </div>
    </template>

    <!-- Brand-new empty DB onboarding -->
    <div v-else-if="stats && stats.summary.totalAllTime === 0" class="space-y-5">
      <div class="border border-default bg-muted/30 p-6 sm:p-8 text-center">
        <UIcon name="i-lucide-activity" class="w-8 h-8 text-muted mx-auto mb-3" />
        <h2 class="text-base font-semibold text-highlighted">
          No events recorded yet
        </h2>
        <p class="text-sm text-muted mt-1.5 max-w-lg mx-auto">
          Point Sonarr, Radarr, Prowlarr, Zerobyte, Portabase, Shelfmark, or any ntfy client at AuditArr.
          Incoming events appear here in real time.
        </p>
        <div class="flex flex-wrap items-center justify-center gap-2 mt-4">
          <UButton
            to="/messages"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-heroicons-inbox"
          >
            Open Messages
          </UButton>
        </div>
      </div>

      <IntegrationsPanel @sent="handleTestSent" />
    </div>

    <!-- Populated dashboard -->
    <template v-else-if="stats">
      <!-- Empty window notice when older events exist -->
      <UAlert
        v-if="stats.summary.totalInRange === 0"
        color="neutral"
        variant="outline"
        icon="i-heroicons-clock"
        :title="`No events in the ${rangeWindowLabel}`"
        :description="`${stats.summary.totalAllTime.toLocaleString()} total events are recorded outside this window.`"
      >
        <template #actions>
          <div class="flex flex-wrap items-center gap-1.5">
            <UButton
              v-for="opt in fallbackRangeOptions"
              :key="`fallback-${opt.value}`"
              color="neutral"
              variant="outline"
              size="xs"
              @click="selectRange(opt.value)"
            >
              View {{ opt.label }}
            </UButton>
          </div>
        </template>
      </UAlert>

      <!-- Row 1: Unified hairline metrics strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-px bg-(--ui-border) border border-default">
        <NuxtLink
          :to="buildMessagesLink()"
          class="bg-default p-3.5 sm:p-4 hover:bg-muted transition-colors flex flex-col gap-1 min-w-0"
        >
          <span class="swiss-label">Events</span>
          <p class="text-2xl sm:text-3xl font-semibold font-mono tracking-tight text-highlighted leading-tight tabular-nums">
            {{ stats.summary.totalInRange.toLocaleString() }}
          </p>
          <p class="font-mono text-[11px] text-muted flex items-center gap-1 min-w-0 truncate">
            <template v-if="trendInfo">
              <span :class="trendInfo.colorClass" class="font-medium tabular-nums">{{ trendInfo.value }}</span>
              <span class="text-dimmed truncate">{{ trendInfo.suffix }}</span>
            </template>
            <template v-else>
              {{ stats.summary.last24hCount.toLocaleString() }} in last 24h
            </template>
          </p>
        </NuxtLink>

        <NuxtLink
          :to="buildMessagesLink()"
          class="bg-default p-3.5 sm:p-4 hover:bg-muted transition-colors flex flex-col gap-1 min-w-0"
        >
          <span class="swiss-label">Active Topics</span>
          <p class="text-2xl sm:text-3xl font-semibold font-mono tracking-tight text-highlighted leading-tight tabular-nums">
            {{ stats.summary.activeTopics.toLocaleString() }}
          </p>
          <p class="font-mono text-[11px] text-dimmed truncate">
            <template v-if="topTopic">
              Top: <span class="text-default font-medium">{{ topTopic.topic }}</span> ({{ topTopic.count.toLocaleString() }})
            </template>
            <template v-else>
              None active
            </template>
          </p>
        </NuxtLink>

        <NuxtLink
          :to="buildMessagesLink({ minPriority: '4' })"
          class="bg-default p-3.5 sm:p-4 hover:bg-muted transition-colors flex flex-col gap-1 min-w-0"
        >
          <span class="swiss-label">High &amp; Urgent</span>
          <p
            class="text-2xl sm:text-3xl font-semibold font-mono tracking-tight leading-tight tabular-nums"
            :class="stats.summary.urgentCount > 0 ? 'text-error' : (stats.summary.highPriorityCount > 0 ? 'text-warning' : 'text-highlighted')"
          >
            {{ stats.summary.highPriorityCount.toLocaleString() }}
          </p>
          <p class="font-mono text-[11px] truncate">
            <span
              v-if="stats.summary.urgentCount > 0"
              class="text-error font-medium"
            >
              {{ stats.summary.urgentCount.toLocaleString() }} urgent
            </span>
            <span v-else class="text-dimmed tabular-nums">
              {{ highPriorityShare }}% of events
            </span>
          </p>
        </NuxtLink>

        <NuxtLink
          :to="{ path: '/messages', query: { startDate: formatUtcDateDaysAgo(1) } }"
          class="bg-default p-3.5 sm:p-4 hover:bg-muted transition-colors flex flex-col gap-1 min-w-0"
        >
          <span class="swiss-label">Last 24 Hours</span>
          <p class="text-2xl sm:text-3xl font-semibold font-mono tracking-tight text-highlighted leading-tight tabular-nums">
            {{ stats.summary.last24hCount.toLocaleString() }}
          </p>
          <p class="font-mono text-[11px] text-dimmed truncate tabular-nums">
            {{ stats.summary.totalAllTime.toLocaleString() }} all-time
          </p>
        </NuxtLink>
      </div>

      <!-- Row 2: Activity timeline -->
      <DashboardActivityChart
        :buckets="stats.timeline"
        :granularity="stats.timelineGranularity"
        :range="stats.range"
        @select-bucket="handleSelectBucket"
      />

      <!-- Row 3: Unified hairline breakdown grid -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-px bg-(--ui-border) border border-default">
        <!-- Left 7 cols: Events by Topic ledger -->
        <section class="lg:col-span-7 bg-default flex flex-col min-w-0">
          <div class="px-4 py-3 border-b border-default flex items-center justify-between gap-2">
            <h2 class="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-highlighted">
              Events by Topic
            </h2>
            <div class="flex items-center gap-3">
              <UButton
                v-if="stats.byTopic.length > 10"
                color="neutral"
                variant="ghost"
                size="xs"
                @click="showAllTopics = !showAllTopics"
              >
                <span class="font-mono text-[11px]">
                  {{ showAllTopics ? 'Top 10' : `All (${stats.byTopic.length})` }}
                </span>
              </UButton>
              <span class="font-mono text-[11px] text-dimmed tabular-nums">
                {{ stats.byTopic.length }}
              </span>
            </div>
          </div>

          <div
            v-if="stats.byTopic.length > 0"
            class="px-4 py-2 border-b border-default bg-muted/60 flex items-center justify-between gap-3 text-[11px] font-mono uppercase tracking-[0.06em] text-dimmed"
            aria-hidden="true"
          >
            <span>Source</span>
            <div class="flex items-center gap-4 shrink-0">
              <span class="hidden sm:inline w-16 text-right">Last</span>
              <span class="w-10 text-right">Count</span>
              <span class="w-9 text-right">Share</span>
            </div>
          </div>

          <div v-if="stats.byTopic.length === 0" class="py-10 px-4 text-center font-mono text-xs text-muted">
            No topic activity in this range.
          </div>

          <div v-else class="divide-y divide-default">
            <NuxtLink
              v-for="item in visibleTopics"
              :key="item.topic"
              :to="buildMessagesLink({ topic: item.topic })"
              class="block px-4 py-2.5 hover:bg-muted transition-colors group"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <UIcon :name="getTopicIcon(item.topic)" class="w-4 h-4 text-muted group-hover:text-highlighted shrink-0 transition-colors" />
                  <span class="font-mono text-sm font-medium text-highlighted truncate">
                    {{ item.topic }}
                  </span>
                  <span
                    v-if="item.highPriorityCount > 0"
                    class="font-mono text-[11px] tabular-nums shrink-0"
                    :class="item.urgentCount > 0 ? 'text-error' : 'text-warning'"
                  >
                    {{ item.highPriorityCount }} alert{{ item.highPriorityCount === 1 ? '' : 's' }}
                  </span>
                </div>

                <div class="flex items-center gap-4 font-mono text-xs shrink-0 tabular-nums">
                  <span class="hidden sm:inline w-16 text-right text-dimmed" :title="new Date(item.lastMessageAt).toLocaleString()">
                    {{ formatRelativeTime(item.lastMessageAt, nowMs) }}
                  </span>
                  <span class="w-10 text-right font-semibold text-highlighted">
                    {{ item.count.toLocaleString() }}
                  </span>
                  <span class="w-9 text-right text-dimmed">
                    {{ getSharePercent(item.count, stats.summary.totalInRange) }}%
                  </span>
                </div>
              </div>

              <div class="mt-2 h-1 w-full bg-elevated overflow-hidden">
                <div
                  class="h-full transition-all"
                  :class="item.urgentCount > 0 ? 'bg-inverted/85' : 'bg-inverted/65 group-hover:bg-inverted'"
                  :style="{ width: getBarWidth(item.count, maxTopicCount) }"
                />
              </div>
            </NuxtLink>
          </div>
        </section>

        <!-- Right 5 cols: Priority & Tags -->
        <div class="lg:col-span-5 bg-(--ui-border) flex flex-col gap-px min-w-0">
          <!-- Events by Priority -->
          <section class="bg-default">
            <div class="px-4 py-3 border-b border-default">
              <h2 class="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-highlighted">
                Events by Priority
              </h2>
            </div>

            <div class="p-4 space-y-3">
              <!-- Sharp segmented distribution bar -->
              <div
                class="h-1.5 w-full bg-elevated overflow-hidden flex gap-px"
                role="img"
                aria-label="Priority distribution bar"
              >
                <div
                  v-for="tier in stats.byPriority"
                  v-show="tier.count > 0"
                  :key="`seg-${tier.priority}`"
                  class="h-full transition-all"
                  :class="getPriorityBarClass(tier.priority)"
                  :style="{ width: getSegmentWidth(tier.count, stats.summary.totalInRange) }"
                  :title="`${getPriorityLabel(tier.priority)}: ${tier.count}`"
                />
              </div>

              <div class="space-y-1.5">
                <NuxtLink
                  v-for="tier in stats.byPriority"
                  :key="tier.priority"
                  :to="buildMessagesLink({ priority: String(tier.priority) })"
                  class="flex items-center gap-2.5 px-2 py-1 -mx-2 hover:bg-muted transition-colors"
                >
                  <span
                    class="w-2 h-2 shrink-0"
                    :class="getPriorityBarClass(tier.priority)"
                  />
                  <span class="font-mono text-[11px] text-dimmed w-5 shrink-0">
                    P{{ tier.priority }}
                  </span>
                  <span class="text-xs text-default w-16 shrink-0">
                    {{ getPriorityLabel(tier.priority) }}
                  </span>
                  <div class="flex-1 h-1 bg-elevated overflow-hidden min-w-8">
                    <div
                      class="h-full transition-all"
                      :class="getPriorityBarClass(tier.priority)"
                      :style="{ width: getBarWidth(tier.count, maxPriorityCount) }"
                    />
                  </div>
                  <span class="font-mono text-xs font-semibold text-highlighted w-8 text-right tabular-nums shrink-0">
                    {{ tier.count.toLocaleString() }}
                  </span>
                  <span class="font-mono text-[11px] text-dimmed w-9 text-right tabular-nums shrink-0">
                    {{ getSharePercent(tier.count, stats.summary.totalInRange) }}%
                  </span>
                </NuxtLink>
              </div>
            </div>
          </section>

          <!-- Top Tags -->
          <section class="bg-default flex-1">
            <div class="px-4 py-3 border-b border-default flex items-center justify-between gap-2">
              <h2 class="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-highlighted">
                Top Tags
              </h2>
              <span class="font-mono text-[11px] text-dimmed tabular-nums">
                {{ stats.topTags.length }}
              </span>
            </div>

            <div class="p-4">
              <div v-if="stats.topTags.length === 0" class="py-4 font-mono text-xs text-muted">
                No tagged events in this range.
              </div>

              <div v-else class="flex flex-wrap gap-1.5">
                <NuxtLink
                  v-for="item in stats.topTags"
                  :key="item.tag"
                  :to="buildMessagesLink({ tag: item.tag })"
                  class="inline-flex items-center gap-1.5 border border-default bg-muted/50 hover:bg-elevated hover:border-accented px-2 py-1 font-mono text-xs transition-colors"
                >
                  <span class="text-default truncate max-w-36">{{ item.tag }}</span>
                  <span class="w-px h-3 bg-(--ui-border)" aria-hidden="true" />
                  <span class="text-dimmed tabular-nums">{{ item.count }}</span>
                </NuxtLink>
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- Row 4: Unified hairline feed grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-px bg-(--ui-border) border border-default">
        <!-- Needs Attention -->
        <section class="bg-default flex flex-col min-w-0">
          <div class="px-4 py-3 border-b border-default flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <h2 class="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-highlighted">
                Needs Attention
              </h2>
              <span class="font-mono text-[11px] text-dimmed tabular-nums">
                {{ stats.summary.unacknowledgedHighPriorityCount.toLocaleString() }}
              </span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <UButton
                v-if="stats.summary.unacknowledgedHighPriorityCount > 0"
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-heroicons-check"
                aria-label="Acknowledge all alerts"
                @click="handleAcknowledgeAll"
              >
                <span class="font-mono text-[11px]">Ack all</span>
              </UButton>
              <UButton
                :to="buildMessagesLink({ minPriority: '4', acknowledged: 'false' })"
                color="neutral"
                variant="ghost"
                size="xs"
                trailing-icon="i-heroicons-chevron-right"
              >
                <span class="font-mono text-[11px]">View all</span>
              </UButton>
            </div>
          </div>

          <div
            v-if="stats.recentHighPriority.length === 0"
            class="py-10 px-4 flex flex-col items-center justify-center text-center"
          >
            <span class="font-mono text-xs uppercase tracking-[0.08em] text-success">All clear</span>
            <p class="text-xs text-muted mt-1">
              No high or urgent alerts in this range.
            </p>
          </div>

          <div v-else class="divide-y divide-default">
            <div
              v-for="msg in stats.recentHighPriority"
              :key="`attn-${msg.id}`"
              class="flex items-stretch border-l-2 hover:bg-muted transition-colors"
              :class="msg.priority === 5 ? 'border-l-error' : 'border-l-warning'"
            >
              <button
                type="button"
                class="flex-1 min-w-0 text-left px-4 py-3 cursor-pointer"
                @click="openEventModal(msg, 'attention')"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span
                      class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] shrink-0"
                      :class="msg.priority === 5 ? 'text-error' : 'text-warning'"
                    >
                      {{ getPriorityLabel(msg.priority) }}
                    </span>
                    <span class="w-px h-3 bg-(--ui-border) shrink-0" aria-hidden="true" />
                    <UIcon :name="getTopicIcon(msg.topic)" class="w-3.5 h-3.5 text-muted shrink-0" />
                    <span class="font-mono text-xs text-muted truncate">{{ msg.topic }}</span>
                  </div>
                  <span class="font-mono text-[11px] text-dimmed whitespace-nowrap shrink-0 tabular-nums" :title="new Date(msg.time).toLocaleString()">
                    {{ formatRelativeTime(msg.time, nowMs) }}
                  </span>
                </div>
                <p class="text-sm font-medium text-highlighted mt-1.5 line-clamp-1 break-words">
                  {{ msg.title || truncate(msg.message, 80) }}
                </p>
                <p v-if="msg.title && msg.message" class="text-xs text-muted mt-0.5 line-clamp-1 break-words">
                  {{ truncate(msg.message, 100) }}
                </p>
              </button>
              <div class="flex items-center pr-2 shrink-0">
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  icon="i-heroicons-check"
                  aria-label="Acknowledge alert"
                  title="Acknowledge alert"
                  @click.stop="handleAcknowledgeMessage(msg.id, true)"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- Recent Activity -->
        <section class="bg-default flex flex-col min-w-0">
          <div class="px-4 py-3 border-b border-default flex items-center justify-between gap-2">
            <h2 class="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-highlighted">
              Recent Activity
            </h2>
            <UButton
              :to="buildMessagesLink()"
              color="neutral"
              variant="ghost"
              size="xs"
              trailing-icon="i-heroicons-chevron-right"
            >
              <span class="font-mono text-[11px]">All messages</span>
            </UButton>
          </div>

          <div
            v-if="stats.recentMessages.length === 0"
            class="py-10 px-4 text-center font-mono text-xs text-muted"
          >
            No recent activity in this range.
          </div>

          <div v-else class="divide-y divide-default">
            <button
              v-for="msg in stats.recentMessages"
              :key="`recent-${msg.id}`"
              type="button"
              class="w-full text-left px-4 py-3 flex items-start gap-2.5 hover:bg-muted transition-colors cursor-pointer"
              @click="openEventModal(msg, 'recent')"
            >
              <span
                class="w-1.5 h-1.5 mt-1.5 shrink-0"
                :class="getPriorityBarClass(msg.priority)"
                :title="getPriorityLabel(msg.priority)"
              />
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <UIcon :name="getTopicIcon(msg.topic)" class="w-3.5 h-3.5 text-muted shrink-0" />
                    <span class="font-mono text-xs text-muted truncate">{{ msg.topic }}</span>
                  </div>
                  <span class="font-mono text-[11px] text-dimmed whitespace-nowrap shrink-0 tabular-nums" :title="new Date(msg.time).toLocaleString()">
                    {{ formatRelativeTime(msg.time, nowMs) }}
                  </span>
                </div>
                <p class="text-sm font-medium text-highlighted mt-1 line-clamp-1 break-words">
                  {{ msg.title || truncate(msg.message, 80) }}
                </p>
                <p v-if="msg.title && msg.message" class="text-xs text-muted mt-0.5 line-clamp-1 break-words">
                  {{ truncate(msg.message, 100) }}
                </p>
              </div>
            </button>
          </div>
        </section>
      </div>
    </template>

    <!-- Event detail modal -->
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

    <!-- Setup modal -->
    <UModal v-model:open="isSetupOpen" :ui="setupModalUi">
      <template #title>
        <span class="flex items-center gap-2 text-sm font-mono font-semibold uppercase tracking-[0.06em] text-highlighted">
          <UIcon name="i-lucide-plug" class="w-4 h-4 text-muted shrink-0" />
          Integrations &amp; Setup
        </span>
      </template>

      <template #description>
        Configure native webhooks or ntfy endpoints for your homelab services and send a test notification.
      </template>

      <template #close>
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-heroicons-x-mark"
          aria-label="Close setup modal"
          class="absolute top-4 end-4"
        />
      </template>

      <template #body>
        <IntegrationsPanel :embedded="true" @sent="handleTestSent" />
      </template>
    </UModal>
  </UContainer>
</template>

<script setup lang="ts">
import {
  buildStreamUrl,
  isUnauthorizedError,
  type DashboardRange,
  type MessageResponse,
  type TimelineBucket,
} from '~/utils/api';
import { formatRelativeTime } from '~/utils/formatTime';
import { getTopicIcon } from '~/utils/topicIcons';

useSeoMeta({
  title: 'Dashboard — AuditArr',
  description: 'Event breakdown, activity trends, and live alerts across your homelab services.',
});

const rangeOptions: Array<{ value: DashboardRange; label: string }> = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: 'all', label: 'All' },
];

function isDashboardRange(value: unknown): value is DashboardRange {
  return value === '24h' || value === '7d' || value === '30d' || value === 'all';
}

function formatUtcDateDaysAgo(daysAgo: number): string {
  const date = new Date(Date.now() - daysAgo * 86400_000);
  return date.toISOString().slice(0, 10);
}

const route = useRoute();
const router = useRouter();
const toast = useToast();
const { token: apiToken, openAuthModal } = useApiToken();

const initialRange: DashboardRange = isDashboardRange(route.query.range) ? route.query.range : '7d';
const { stats, range, loading, error, loadStats, setRange, removeMessage, acknowledgeAlert, acknowledgeAllAlerts } = useDashboard(initialRange);
const { isOpen: isModalOpen, selectedMessage, open: openMessageModal, close: closeMessageModal } = useMessageModal();

const modalSource = ref<'attention' | 'recent'>('recent');
const isSetupOpen = ref(false);
const showAllTopics = ref(false);
const liveEnabled = ref(true);
const sseState = ref<'connected' | 'connecting' | 'reconnecting' | 'paused'>('paused');
const nowMs = ref(Date.now());

const setupModalUi = {
  content: 'max-w-3xl w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)]',
  header: 'shrink-0 relative items-start gap-3 p-3.5 sm:px-6 sm:py-4 border-b border-default',
  wrapper: 'min-w-0 flex-1 pr-9',
  body: 'flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-6',
};

const isAuthError = computed(() => Boolean(error.value && isUnauthorizedError(error.value)));

const rangeWindowLabel = computed(() => {
  switch (range.value) {
    case '24h': return 'last 24 hours';
    case '7d': return 'last 7 days';
    case '30d': return 'last 30 days';
    case 'all': return 'selected range';
    default: return 'last 7 days';
  }
});

const rangeShortSubtitle = computed(() => {
  switch (range.value) {
    case '24h': return 'last 24h';
    case '7d': return 'last 7 days';
    case '30d': return 'last 30 days';
    case 'all': return 'all time';
    default: return 'last 7 days';
  }
});

const fallbackRangeOptions = computed(() => {
  const candidates: Array<{ value: DashboardRange; label: string }> = [
    { value: '7d', label: '7d' },
    { value: '30d', label: '30d' },
    { value: 'all', label: 'All time' },
  ];
  return candidates.filter(opt => opt.value !== range.value);
});

const activeRangeStartDate = computed(() => {
  if (range.value === '24h') return formatUtcDateDaysAgo(1);
  if (range.value === '7d') return formatUtcDateDaysAgo(6);
  if (range.value === '30d') return formatUtcDateDaysAgo(29);
  return undefined;
});

const buildMessagesLink = (extra: Record<string, string> = {}) => {
  const query: Record<string, string> = {};
  if (activeRangeStartDate.value) {
    query.startDate = activeRangeStartDate.value;
  }
  return { path: '/messages', query: { ...query, ...extra } };
};

const trendInfo = computed(() => {
  if (!stats.value || stats.value.summary.previousPeriodTotal === null) return null;
  const current = stats.value.summary.totalInRange;
  const prev = stats.value.summary.previousPeriodTotal;
  if (prev === 0) {
    if (current === 0) {
      return { value: '0%', suffix: 'vs prior period', colorClass: 'text-dimmed' };
    }
    return { value: 'New', suffix: 'vs prior period', colorClass: 'text-highlighted' };
  }
  const pct = Math.round(((current - prev) / prev) * 100);
  if (pct > 0) {
    return { value: `+${pct}%`, suffix: 'vs prior period', colorClass: 'text-highlighted' };
  }
  if (pct < 0) {
    return { value: `${pct}%`, suffix: 'vs prior period', colorClass: 'text-muted' };
  }
  return { value: '0%', suffix: 'vs prior period', colorClass: 'text-dimmed' };
});

const topTopic = computed(() => stats.value?.byTopic[0] ?? null);

const highPriorityShare = computed(() => {
  if (!stats.value || stats.value.summary.totalInRange === 0) return 0;
  return Math.round((stats.value.summary.highPriorityCount / stats.value.summary.totalInRange) * 100);
});

const visibleTopics = computed(() => {
  if (!stats.value) return [];
  return showAllTopics.value ? stats.value.byTopic : stats.value.byTopic.slice(0, 10);
});

const maxTopicCount = computed(() => (
  stats.value?.byTopic.reduce((max, item) => Math.max(max, item.count), 0) ?? 0
));

const maxPriorityCount = computed(() => (
  stats.value?.byPriority.reduce((max, item) => Math.max(max, item.count), 0) ?? 0
));

const getSharePercent = (count: number, total: number) => {
  if (total <= 0) return 0;
  return Math.round((count / total) * 100);
};

const getBarWidth = (count: number, max: number) => {
  if (count <= 0 || max <= 0) return '0%';
  return `${Math.max(2, (count / max) * 100)}%`;
};

const getSegmentWidth = (count: number, total: number) => {
  if (count <= 0 || total <= 0) return '0%';
  return `${(count / total) * 100}%`;
};

const getPriorityLabel = (priority: number) => {
  return { 1: 'Min', 2: 'Low', 3: 'Default', 4: 'High', 5: 'Urgent' }[priority] ?? 'Default';
};

const getPriorityBarClass = (priority: number) => {
  return {
    1: 'bg-accented/60',
    2: 'bg-accented',
    3: 'bg-inverted/65',
    4: 'bg-warning',
    5: 'bg-error',
  }[priority] ?? 'bg-inverted/65';
};

const truncate = (str: string, length: number) => {
  if (!str) return '';
  return str.length > length ? `${str.slice(0, length)}...` : str;
};

const syncRangeQuery = (nextRange: DashboardRange) => {
  const nextQuery = { ...route.query };
  if (nextRange === '7d') {
    delete nextQuery.range;
  }
  else {
    nextQuery.range = nextRange;
  }
  void router.replace({ query: nextQuery });
};

const selectRange = (nextRange: DashboardRange) => {
  showAllTopics.value = false;
  syncRangeQuery(nextRange);
  void setRange(nextRange);
};

const manualRefresh = () => {
  void loadStats(range.value);
};

const handleTestSent = () => {
  void loadStats(range.value);
};

const handleSelectBucket = (bucket: TimelineBucket) => {
  const day = bucket.bucket.slice(0, 10);
  void router.push({
    path: '/messages',
    query: { startDate: day, endDate: day },
  });
};

// Modal navigation across active list
const activeModalList = computed<MessageResponse[]>(() => {
  if (!stats.value) return [];
  return modalSource.value === 'attention'
    ? stats.value.recentHighPriority
    : stats.value.recentMessages;
});

const selectedIndex = computed(() => {
  if (!selectedMessage.value) return -1;
  return activeModalList.value.findIndex(m => m.id === selectedMessage.value?.id);
});

const hasPreviousMessage = computed(() => selectedIndex.value > 0);
const hasNextMessage = computed(() => selectedIndex.value >= 0 && selectedIndex.value < activeModalList.value.length - 1);
const modalPositionLabel = computed(() => (
  selectedIndex.value >= 0 ? `${selectedIndex.value + 1} / ${activeModalList.value.length}` : undefined
));

const openEventModal = (msg: MessageResponse, source: 'attention' | 'recent') => {
  modalSource.value = source;
  openMessageModal(msg);
};

const openPreviousMessage = () => {
  if (!hasPreviousMessage.value) return;
  const prev = activeModalList.value[selectedIndex.value - 1];
  if (prev) openMessageModal(prev);
};

const openNextMessage = () => {
  if (!hasNextMessage.value) return;
  const next = activeModalList.value[selectedIndex.value + 1];
  if (next) openMessageModal(next);
};

const handleDeleteMessage = async (id: string) => {
  try {
    await removeMessage(id);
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
    const updated = await acknowledgeAlert(id, acknowledged);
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
      title: 'Failed to update alert',
      description: e instanceof Error ? e.message : 'Request failed',
      color: 'error',
    });
  }
};

const handleAcknowledgeAll = async () => {
  try {
    const count = await acknowledgeAllAlerts();
    toast.add({
      title: `Acknowledged ${count} ${count === 1 ? 'alert' : 'alerts'}`,
      color: 'success',
    });
  }
  catch (e) {
    if (isUnauthorizedError(e)) {
      openAuthModal();
      return;
    }
    toast.add({
      title: 'Failed to acknowledge alerts',
      description: e instanceof Error ? e.message : 'Request failed',
      color: 'error',
    });
  }
};

const handleModalFilterTopic = (topic: string) => {
  closeMessageModal();
  void router.push(buildMessagesLink({ topic }));
};

const handleModalFilterTag = (tag: string) => {
  closeMessageModal();
  void router.push(buildMessagesLink({ tag }));
};

// Live SSE controls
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

let eventSource: EventSource | null = null;
let liveRefreshTimer: ReturnType<typeof setTimeout> | undefined;
let relativeTimeTimer: ReturnType<typeof setInterval> | undefined;

const scheduleLiveRefresh = () => {
  if (liveRefreshTimer) {
    clearTimeout(liveRefreshTimer);
  }
  liveRefreshTimer = setTimeout(() => {
    liveRefreshTimer = undefined;
    void loadStats(range.value);
  }, 400);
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
  eventSource.addEventListener('message', scheduleLiveRefresh);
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

const handlePageKeydown = (event: KeyboardEvent) => {
  if (isModalOpen.value || isSetupOpen.value) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target) {
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return;
    }
  }
  if (event.key === 'r') {
    event.preventDefault();
    manualRefresh();
  }
};

watch(apiToken, () => {
  void loadStats(range.value);
  if (liveEnabled.value) {
    connectStream();
  }
});

onMounted(() => {
  void loadStats(range.value);
  connectStream();
  relativeTimeTimer = setInterval(() => {
    nowMs.value = Date.now();
  }, 60_000);
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handlePageKeydown);
  }
});

onUnmounted(() => {
  if (liveRefreshTimer) clearTimeout(liveRefreshTimer);
  if (relativeTimeTimer) clearInterval(relativeTimeTimer);
  disconnectStream();
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handlePageKeydown);
  }
});
</script>
