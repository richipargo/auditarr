<template>
  <section class="border border-default bg-default">
    <div class="px-4 py-3 border-b border-default flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
        <h2 class="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-highlighted">
          Event Activity
        </h2>
        <span class="font-mono text-[11px] text-dimmed">
          {{ subtitle }}
        </span>
      </div>

      <div class="flex items-center gap-3 font-mono text-[11px] text-muted">
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2 h-2 bg-inverted/75" />
          Normal
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2 h-2 bg-warning" />
          High
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2 h-2 bg-error" />
          Urgent
        </span>
      </div>
    </div>

    <div class="p-4">
      <!-- Reserved readout strip to prevent layout shift on hover/focus -->
      <p class="min-h-5 font-mono text-xs text-muted truncate" aria-live="polite">
        <template v-if="activeBucket">
          <span class="font-medium text-highlighted">{{ formatBucketLongLabel(activeBucket.bucket) }}</span>
          <span> &middot; {{ activeBucket.total.toLocaleString() }} total</span>
          <span v-if="highOnlyCount(activeBucket) > 0" class="text-warning"> &middot; {{ highOnlyCount(activeBucket) }} high</span>
          <span v-if="activeBucket.urgent > 0" class="text-error"> &middot; {{ activeBucket.urgent }} urgent</span>
          <span class="text-dimmed"> &middot; click to filter</span>
        </template>
        <template v-else-if="peakBucket && peakBucket.total > 0">
          Peak <span class="font-medium text-highlighted">{{ formatBucketLongLabel(peakBucket.bucket) }}</span>
          <span class="text-dimmed"> ({{ peakBucket.total.toLocaleString() }} {{ peakBucket.total === 1 ? 'event' : 'events' }})</span>
        </template>
        <template v-else>
          No events recorded in this window.
        </template>
      </p>

      <!-- Chart area -->
      <div class="mt-3 flex items-stretch gap-2">
        <!-- Y-axis ticks -->
        <div class="flex flex-col justify-between items-end h-40 sm:h-48 py-0.5 text-[10px] sm:text-[11px] font-mono text-dimmed shrink-0 w-7 sm:w-8 select-none tabular-nums" aria-hidden="true">
          <span>{{ maxTotal }}</span>
          <span>{{ midTickLabel }}</span>
          <span>0</span>
        </div>

        <!-- Bars + X-axis -->
        <div class="flex-1 min-w-0">
          <div class="relative h-40 sm:h-48">
            <!-- Hairline horizontal gridlines -->
            <div class="absolute inset-0 flex flex-col justify-between pointer-events-none" aria-hidden="true">
              <div class="border-t border-default/70" />
              <div class="border-t border-dashed border-default/60" />
              <div class="border-t border-default" />
            </div>

            <div
              class="relative z-10 h-full flex items-end"
              :class="gapClass"
              role="group"
              aria-label="Event activity timeline"
            >
              <button
                v-for="item in buckets"
                :key="item.bucket"
                type="button"
                class="group flex-1 min-w-0 h-full flex flex-col justify-end items-center focus:outline-none focus-visible:ring-1 focus-visible:ring-highlighted cursor-pointer"
                :aria-label="getBarAriaLabel(item)"
                @mouseenter="activeBucketKey = item.bucket"
                @focus="activeBucketKey = item.bucket"
                @mouseleave="activeBucketKey = null"
                @blur="activeBucketKey = null"
                @click="emit('select-bucket', item)"
              >
                <div
                  v-if="item.total > 0"
                  class="w-full flex flex-col-reverse overflow-hidden transition-opacity min-h-[2px]"
                  :class="[barWidthClass, activeBucketKey && activeBucketKey !== item.bucket ? 'opacity-50' : 'opacity-100']"
                  :style="{ height: getBarHeight(item.total) }"
                >
                  <div
                    v-if="normalCount(item) > 0"
                    class="w-full bg-inverted/70 group-hover:bg-inverted transition-colors"
                    :style="{ height: getSegmentPercent(normalCount(item), item.total) }"
                  />
                  <div
                    v-if="highOnlyCount(item) > 0"
                    class="w-full bg-warning/90 group-hover:bg-warning transition-colors"
                    :style="{ height: getSegmentPercent(highOnlyCount(item), item.total) }"
                  />
                  <div
                    v-if="item.urgent > 0"
                    class="w-full bg-error/90 group-hover:bg-error transition-colors"
                    :style="{ height: getSegmentPercent(item.urgent, item.total) }"
                  />
                </div>
                <div
                  v-else
                  class="w-full h-px bg-(--ui-border-accented) group-hover:bg-inverted/60 transition-colors"
                  :class="barWidthClass"
                />
              </button>
            </div>
          </div>

          <!-- X-axis labels -->
          <div class="mt-2 flex" :class="gapClass" aria-hidden="true">
            <div
              v-for="(item, index) in buckets"
              :key="`tick-${item.bucket}`"
              class="flex-1 min-w-0 text-center overflow-visible"
            >
              <span
                v-if="shouldShowTick(index)"
                class="inline-block font-mono text-[10px] sm:text-[11px] text-dimmed whitespace-nowrap tabular-nums"
              >
                {{ formatBucketShortLabel(item.bucket) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { DashboardRange, TimelineBucket } from '~/utils/api';

const props = defineProps<{
  buckets: TimelineBucket[];
  granularity: 'hour' | 'day';
  range: DashboardRange;
}>();

const emit = defineEmits<{
  'select-bucket': [bucket: TimelineBucket];
}>();

const activeBucketKey = ref<string | null>(null);

const subtitle = computed(() => {
  if (props.granularity === 'hour') return '24h · hourly';
  if (props.range === '7d') return '7d · daily';
  return '30d · daily';
});

const maxTotal = computed(() => {
  const max = props.buckets.reduce((acc, item) => Math.max(acc, item.total), 0);
  return max > 0 ? max : 1;
});

const midTickLabel = computed(() => {
  const mid = maxTotal.value / 2;
  return Number.isInteger(mid) ? String(mid) : mid.toFixed(1);
});

const peakBucket = computed<TimelineBucket | null>(() => {
  if (props.buckets.length === 0) return null;
  return props.buckets.reduce((best, current) => (current.total > best.total ? current : best), props.buckets[0]!);
});

const activeBucket = computed<TimelineBucket | null>(() => {
  if (!activeBucketKey.value) return null;
  return props.buckets.find(item => item.bucket === activeBucketKey.value) ?? null;
});

const gapClass = computed(() => (
  props.buckets.length > 14 ? 'gap-[2px] sm:gap-1' : 'gap-1 sm:gap-2'
));

const barWidthClass = computed(() => (
  props.buckets.length <= 10 ? 'max-w-12' : ''
));

const highOnlyCount = (bucket: TimelineBucket) => Math.max(0, bucket.highPriority - bucket.urgent);
const normalCount = (bucket: TimelineBucket) => Math.max(0, bucket.total - bucket.highPriority);

const getBarHeight = (total: number) => `${Math.max(0, (total / maxTotal.value) * 100)}%`;
const getSegmentPercent = (count: number, total: number) => `${total > 0 ? (count / total) * 100 : 0}%`;

const formatBucketShortLabel = (bucket: string) => {
  if (props.granularity === 'day') {
    const date = new Date(`${bucket}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return bucket;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  const date = new Date(bucket);
  if (Number.isNaN(date.getTime())) return bucket;
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
};

const formatBucketLongLabel = (bucket: string) => {
  if (props.granularity === 'day') {
    const date = new Date(`${bucket}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return bucket;
    return date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }
  const date = new Date(bucket);
  if (Number.isNaN(date.getTime())) return bucket;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

const shouldShowTick = (index: number) => {
  const len = props.buckets.length;
  if (len <= 7) return true;
  if (index === 0 || index === len - 1) return true;
  const step = len <= 25 ? 6 : 7;
  return index % step === 0 && index < len - 2;
};

const getBarAriaLabel = (item: TimelineBucket) => {
  const label = formatBucketLongLabel(item.bucket);
  const parts = [`${label}: ${item.total} ${item.total === 1 ? 'event' : 'events'}`];
  const highOnly = highOnlyCount(item);
  if (highOnly > 0) parts.push(`${highOnly} high`);
  if (item.urgent > 0) parts.push(`${item.urgent} urgent`);
  return `${parts.join(', ')}. Click to view messages.`;
};
</script>
