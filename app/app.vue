<template>
  <UApp>
    <div class="min-h-screen flex flex-col bg-default">
      <UHeader
        class="border-b border-default bg-default/95 backdrop-blur-sm"
        :ui="{ container: 'px-4 sm:px-6 lg:px-8 gap-3' }"
      >
        <template #left>
          <div class="flex items-center gap-4 min-w-0 h-full">
            <NuxtLink to="/" class="flex items-center gap-2 hover:opacity-75 transition-opacity shrink-0">
              <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-highlighted" />
              <span class="font-semibold text-sm tracking-tight text-highlighted">AuditArr</span>
            </NuxtLink>

            <span class="hidden sm:block h-4 w-px bg-(--ui-border) shrink-0" aria-hidden="true" />

            <nav class="hidden sm:flex items-center gap-4 h-(--ui-header-height)" aria-label="Primary navigation">
              <NuxtLink
                to="/"
                class="h-full inline-flex items-center font-mono text-xs uppercase tracking-[0.06em] border-b-2 transition-colors"
                :class="isDashboardRoute
                  ? 'border-highlighted text-highlighted font-medium'
                  : 'border-transparent text-muted hover:text-highlighted'"
              >
                Dashboard
              </NuxtLink>
              <NuxtLink
                to="/messages"
                class="h-full inline-flex items-center font-mono text-xs uppercase tracking-[0.06em] border-b-2 transition-colors"
                :class="isMessagesRoute
                  ? 'border-highlighted text-highlighted font-medium'
                  : 'border-transparent text-muted hover:text-highlighted'"
              >
                Messages
              </NuxtLink>
            </nav>
          </div>
        </template>

        <template #right>
          <UButton
            variant="ghost"
            color="neutral"
            size="sm"
            icon="i-heroicons-key"
            aria-label="API token settings"
            :title="hasToken ? 'API token configured' : 'Configure API token'"
            class="relative"
            @click="openAuthModal"
          >
            <span
              v-if="hasToken"
              class="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-success"
              aria-hidden="true"
            />
          </UButton>
          <UColorModeButton size="sm" />
        </template>

        <template #body>
          <nav class="flex flex-col gap-1" aria-label="Mobile navigation">
            <UButton
              to="/"
              :variant="isDashboardRoute ? 'soft' : 'ghost'"
              color="neutral"
              icon="i-lucide-layout-dashboard"
              label="Dashboard"
              class="justify-start font-mono text-xs uppercase tracking-[0.06em]"
            />
            <UButton
              to="/messages"
              :variant="isMessagesRoute ? 'soft' : 'ghost'"
              color="neutral"
              icon="i-heroicons-inbox"
              label="Messages"
              class="justify-start font-mono text-xs uppercase tracking-[0.06em]"
            />
          </nav>
        </template>
      </UHeader>

      <NuxtRouteAnnouncer />

      <UMain class="flex-1">
        <NuxtPage />
      </UMain>

      <footer class="border-t border-default py-2.5 bg-muted/30">
        <UContainer class="flex items-center justify-between gap-2 font-mono text-[11px] text-dimmed">
          <span class="uppercase tracking-[0.08em]">AuditArr</span>
          <span :title="appCommit ? `Commit ${appCommit}` : undefined" class="tabular-nums">
            v{{ appVersion }}<template v-if="shortCommit"> &middot; {{ shortCommit }}</template>
          </span>
        </UContainer>
      </footer>

      <AuthTokenModal />
    </div>
  </UApp>
</template>

<script setup lang="ts">
const route = useRoute();
const isDashboardRoute = computed(() => route.path === '/');
const isMessagesRoute = computed(() => route.path.startsWith('/messages'));
const { hasToken, openAuthModal } = useApiToken();
const runtimeConfig = useRuntimeConfig();
const appVersion = computed(() => runtimeConfig.public.appVersion || 'dev');
const appCommit = computed(() => runtimeConfig.public.appCommit || '');
const shortCommit = computed(() => (appCommit.value ? appCommit.value.slice(0, 7) : ''));
</script>
