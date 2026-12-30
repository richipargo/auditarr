<template>
  <section :class="embedded ? 'space-y-4' : 'rounded-lg border border-default bg-elevated/30 p-4 sm:p-6 space-y-5'">
    <div v-if="!embedded" class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-dimmed uppercase tracking-wider">
          Interactive Setup
        </h2>
        <p class="text-sm text-muted mt-1">
          Copy-ready endpoints using <code class="font-mono text-default bg-elevated px-1.5 py-0.5 rounded">{{ origin }}</code>
        </p>
      </div>
      <UButton
        to="/messages"
        variant="ghost"
        color="neutral"
        size="xs"
        icon="i-heroicons-inbox"
      >
        Open Messages
      </UButton>
    </div>
    <p v-else class="text-sm text-muted">
      Copy-ready endpoints using <code class="font-mono text-default bg-elevated px-1.5 py-0.5 rounded">{{ origin }}</code>
    </p>

    <UTabs
      v-model="activeTab"
      :items="integrationTabs"
      variant="pill"
      size="sm"
      class="w-full"
      :ui="{ list: 'overflow-x-auto flex-nowrap justify-start sm:justify-between max-w-full', trigger: 'shrink-0' }"
    >
      <template #content="{ item }">
        <div class="mt-4 space-y-3">
          <div
            v-for="endpoint in getEndpointsFor(item.value)"
            :key="endpoint.id"
            class="rounded-md border border-default bg-default p-3.5"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-sm font-medium text-highlighted">{{ endpoint.label }}</span>
                <UBadge
                  v-if="endpoint.recommended"
                  color="primary"
                  variant="soft"
                  size="xs"
                >
                  Recommended
                </UBadge>
              </div>
              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                :icon="copiedId === endpoint.id ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
                @click="copyValue(endpoint.id, endpoint.url)"
              >
                {{ copiedId === endpoint.id ? 'Copied' : 'Copy' }}
              </UButton>
            </div>
            <code class="block font-mono text-xs sm:text-sm text-default bg-elevated/70 rounded px-2.5 py-2 break-all">
              {{ endpoint.url }}
            </code>
            <p class="text-xs text-muted mt-2">
              {{ endpoint.note }}
            </p>
          </div>
        </div>
      </template>
    </UTabs>

    <!-- Send Test Notification -->
    <div class="border-t border-default pt-4 flex flex-col sm:flex-row sm:items-end gap-3">
      <UFormField label="Test Topic" size="sm" class="sm:w-44">
        <USelect
          v-model="testTopic"
          :items="testTopicOptions"
          class="w-full"
        />
      </UFormField>

      <UButton
        color="primary"
        variant="solid"
        size="sm"
        icon="i-heroicons-paper-airplane"
        :loading="sendingTest"
        class="w-full sm:w-auto justify-center"
        @click="sendTestNotification"
      >
        Send Test Notification
      </UButton>

      <p v-if="lastTestResult" class="text-xs sm:ml-auto" :class="lastTestResult.ok ? 'text-success' : 'text-error'">
        {{ lastTestResult.text }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { isUnauthorizedError, postMessage } from '~/utils/api';

interface IntegrationEndpoint {
  id: string;
  label: string;
  url: string;
  note: string;
  recommended?: boolean;
}

withDefaults(defineProps<{
  embedded?: boolean;
}>(), {
  embedded: false,
});

const emit = defineEmits<{
  sent: [];
}>();

const toast = useToast();
const { openAuthModal } = useApiToken();

const origin = ref('http://localhost:3000');
const activeTab = ref('sonarr');
const copiedId = ref<string | null>(null);
const testTopic = ref('test');
const sendingTest = ref(false);
const lastTestResult = ref<{ ok: boolean; text: string } | null>(null);
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    origin.value = window.location.origin;
  }
});

onUnmounted(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
});

const integrationTabs: TabsItem[] = [
  { label: 'Sonarr', value: 'sonarr', icon: 'i-simple-icons-sonarr' },
  { label: 'Radarr', value: 'radarr', icon: 'i-simple-icons-radarr' },
  { label: 'Prowlarr', value: 'prowlarr', icon: 'i-heroicons-magnifying-glass-circle' },
  { label: 'Zerobyte', value: 'zerobyte', icon: 'i-lucide-cloud-backup' },
  { label: 'Portabase', value: 'portabase', icon: 'i-lucide-database-backup' },
  { label: 'Shelfmark', value: 'shelfmark', icon: 'i-lucide-book-marked' },
];

const testTopicOptions = [
  { label: 'test', value: 'test' },
  { label: 'sonarr', value: 'sonarr' },
  { label: 'radarr', value: 'radarr' },
  { label: 'prowlarr', value: 'prowlarr' },
  { label: 'zerobyte', value: 'zerobyte' },
  { label: 'portabase', value: 'portabase' },
  { label: 'shelfmark', value: 'shelfmark' },
];

function getEndpointsFor(appValue: string | number | undefined): IntegrationEndpoint[] {
  const base = origin.value;
  const host = base.replace(/^https?:\/\//, '');
  const isHttps = base.startsWith('https://');
  const key = String(appValue ?? 'sonarr');

  switch (key) {
    case 'sonarr':
      return [
        {
          id: 'sonarr-webhook',
          label: 'Native Webhook',
          url: `${base}/api/webhooks/sonarr`,
          note: 'Settings → Connect → Webhook (POST). Extracts posters, episodes, custom formats, and IMDb/TVDb links.',
          recommended: true,
        },
        {
          id: 'sonarr-ntfy',
          label: 'Built-in ntfy',
          url: `${base}/api/sonarr`,
          note: 'Settings → Connect → ntfy. Supports Bearer token, Basic auth, or ?auth=<token>.',
        },
      ];
    case 'radarr':
      return [
        {
          id: 'radarr-webhook',
          label: 'Native Webhook',
          url: `${base}/api/webhooks/radarr`,
          note: 'Settings → Connect → Webhook (POST). Extracts movie posters, quality, custom formats, and IMDb/TMDb links.',
          recommended: true,
        },
        {
          id: 'radarr-ntfy',
          label: 'Built-in ntfy',
          url: `${base}/api/radarr`,
          note: 'Settings → Connect → ntfy. Supports Bearer token, Basic auth, or ?auth=<token>.',
        },
      ];
    case 'prowlarr':
      return [
        {
          id: 'prowlarr-webhook',
          label: 'Native Webhook',
          url: `${base}/api/webhooks/prowlarr`,
          note: 'Settings → Connect → Webhook (POST). Captures Grab categories/flags, Health checks, updates, and Wiki links.',
          recommended: true,
        },
        {
          id: 'prowlarr-ntfy',
          label: 'Built-in ntfy',
          url: `${base}/api/prowlarr`,
          note: 'Settings → Connect → ntfy.',
        },
      ];
    case 'zerobyte':
      return [
        {
          id: 'zerobyte-webhook',
          label: 'Generic Webhook & Lifecycle Hooks',
          url: `${base}/api/webhooks/zerobyte`,
          note: 'Add this origin to WEBHOOK_ALLOWED_ORIGINS. Use JSON template keys title & message, or empty body on pre/post hooks.',
          recommended: true,
        },
        {
          id: 'zerobyte-ntfy',
          label: 'Built-in ntfy',
          url: base,
          note: 'Set Server URL to this base URL and Topic to api/zerobyte.',
        },
      ];
    case 'portabase':
      return [
        {
          id: 'portabase-webhook',
          label: 'Native Webhook Channel',
          url: `${base}/api/webhooks/portabase`,
          note: 'Notifications → Channels → Webhook. Optionally add header Authorization: Bearer <token>.',
          recommended: true,
        },
        {
          id: 'portabase-ntfy',
          label: 'Built-in ntfy Channel',
          url: `${base}/api`,
          note: 'Set Server URL to this /api root endpoint and Topic Name to portabase.',
        },
      ];
    case 'shelfmark':
      return [
        {
          id: 'shelfmark-json',
          label: 'Apprise JSON Webhook',
          url: `${isHttps ? 'jsons' : 'json'}://${host}/api/webhooks/shelfmark`,
          note: 'Settings → Notifications → Global Notifications. Parses book requests, approvals, rejections, and downloads.',
          recommended: true,
        },
        {
          id: 'shelfmark-ntfy',
          label: 'Apprise ntfy Route',
          url: `${isHttps ? 'ntfys' : 'ntfy'}://${host}/shelfmark`,
          note: 'Posts standard ntfy JSON to root POST /. Personal user routes in Shelfmark require a public hostname.',
        },
      ];
    default:
      return [];
  }
}

async function copyValue(id: string, value: string) {
  try {
    await navigator.clipboard.writeText(value);
    if (copyResetTimer) {
      clearTimeout(copyResetTimer);
    }
    copiedId.value = id;
    copyResetTimer = setTimeout(() => {
      copiedId.value = null;
      copyResetTimer = undefined;
    }, 2000);
    toast.add({ title: 'Endpoint copied', color: 'success' });
  }
  catch {
    toast.add({ title: 'Failed to copy', description: 'Clipboard unavailable', color: 'error' });
  }
}

async function sendTestNotification() {
  sendingTest.value = true;
  lastTestResult.value = null;
  try {
    await postMessage(
      testTopic.value,
      `Test notification sent from AuditArr setup panel to topic "${testTopic.value}".`,
      {
        'X-Title': `AuditArr Test (${testTopic.value})`,
        'X-Priority': '3',
        'X-Tags': 'test,setup',
      },
    );
    lastTestResult.value = { ok: true, text: `Sent to /api/${testTopic.value}` };
    emit('sent');
    toast.add({
      title: 'Test notification sent',
      description: `Delivered to topic "${testTopic.value}".`,
      color: 'success',
    });
  }
  catch (err) {
    if (isUnauthorizedError(err)) {
      lastTestResult.value = { ok: false, text: 'Unauthorized — configure API token' };
      openAuthModal();
    }
    else {
      const msg = err instanceof Error ? err.message : 'Request failed';
      lastTestResult.value = { ok: false, text: msg };
      toast.add({ title: 'Test failed', description: msg, color: 'error' });
    }
  }
  finally {
    sendingTest.value = false;
  }
}
</script>
