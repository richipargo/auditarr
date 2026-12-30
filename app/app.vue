<template>
  <UApp>
    <div class="min-h-screen flex flex-col bg-default">
      <UHeader>
        <template #title>
          <NuxtLink to="/" class="flex items-center gap-2.5 hover:opacity-80 transition-opacity">
            <UIcon name="i-heroicons-shield-check" class="w-5 h-5 text-primary" />
            <span class="font-semibold text-lg tracking-tight">AuditArr</span>
          </NuxtLink>
        </template>

        <template #right>
          <UButton
            to="/"
            :variant="isDashboardRoute ? 'soft' : 'ghost'"
            :color="isDashboardRoute ? 'primary' : 'neutral'"
            icon="i-lucide-layout-dashboard"
            label="Dashboard"
            class="hidden sm:inline-flex"
          />
          <UButton
            to="/messages"
            :variant="isMessagesRoute ? 'soft' : 'ghost'"
            :color="isMessagesRoute ? 'primary' : 'neutral'"
            icon="i-heroicons-inbox"
            label="Messages"
            class="hidden sm:inline-flex"
          />
          <UButton
            :variant="hasToken ? 'soft' : 'ghost'"
            :color="hasToken ? 'primary' : 'neutral'"
            icon="i-heroicons-key"
            aria-label="API token settings"
            :title="hasToken ? 'API token configured' : 'Configure API token'"
            @click="openAuthModal"
          />
          <UColorModeButton />
        </template>

        <template #body>
          <nav class="flex flex-col gap-1" aria-label="Mobile navigation">
            <UButton
              to="/"
              :variant="isDashboardRoute ? 'soft' : 'ghost'"
              :color="isDashboardRoute ? 'primary' : 'neutral'"
              icon="i-lucide-layout-dashboard"
              label="Dashboard"
              class="justify-start"
            />
            <UButton
              to="/messages"
              :variant="isMessagesRoute ? 'soft' : 'ghost'"
              :color="isMessagesRoute ? 'primary' : 'neutral'"
              icon="i-heroicons-inbox"
              label="Messages"
              class="justify-start"
            />
          </nav>
        </template>
      </UHeader>

      <NuxtRouteAnnouncer />

      <UMain class="flex-1">
        <NuxtPage />
      </UMain>

      <footer class="border-t border-default py-4">
        <UContainer class="flex items-center justify-center text-xs text-dimmed">
          <span :title="appCommit ? `Commit ${appCommit}` : undefined">
            AuditArr &middot; v{{ appVersion }}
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
</script>
