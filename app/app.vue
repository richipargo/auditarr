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
              :variant="!isMessagesRoute ? 'soft' : 'ghost'"
              :color="!isMessagesRoute ? 'primary' : 'neutral'"
              icon="i-heroicons-home"
              label="Home"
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

      <AuthTokenModal />
    </div>
  </UApp>
</template>

<script setup lang="ts">
const route = useRoute();
const isMessagesRoute = computed(() => route.path.startsWith('/messages'));
const { hasToken, openAuthModal } = useApiToken();
</script>
