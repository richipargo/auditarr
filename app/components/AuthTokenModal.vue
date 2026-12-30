<template>
  <UModal v-model:open="isAuthModalOpen" :ui="modalUi">
    <template #title>
      <span class="flex items-center gap-2 text-lg font-semibold text-highlighted">
        <UIcon name="i-heroicons-key" class="w-5 h-5 text-primary flex-shrink-0" />
        API Token Settings
      </span>
    </template>

    <template #description>
      Required only when <code class="font-mono text-default bg-elevated px-1 rounded">AUDITARR_API_TOKEN</code> or
      <code class="font-mono text-default bg-elevated px-1 rounded">AUDITARR_PROTECT_READS</code> is enabled.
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
      <form class="space-y-4" @submit.prevent="handleSave">
        <UFormField
          label="Bearer Token"
          description="Stored locally in your browser and sent with API requests, exports, and live SSE streams."
        >
          <UInput
            v-model="draftToken"
            type="password"
            placeholder="Enter your AUDITARR_API_TOKEN..."
            autocomplete="off"
            icon="i-heroicons-lock-closed"
            class="w-full"
          />
        </UFormField>

        <div class="flex items-center gap-2 text-xs text-muted">
          <UIcon
            :name="hasToken ? 'i-heroicons-check-circle' : 'i-heroicons-lock-open'"
            :class="hasToken ? 'text-success' : 'text-dimmed'"
            class="w-4 h-4 flex-shrink-0"
          />
          <span>
            {{ hasToken ? 'A token is currently saved in this browser.' : 'No token is saved. Requests are sent unauthenticated.' }}
          </span>
        </div>
      </form>
    </template>

    <template #footer>
      <UButton
        v-if="hasToken"
        color="error"
        variant="ghost"
        size="sm"
        icon="i-heroicons-trash"
        @click="handleClear"
      >
        Clear token
      </UButton>
      <span v-else />

      <div class="flex items-center gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          @click="closeAuthModal"
        >
          Cancel
        </UButton>
        <UButton
          color="neutral"
          variant="solid"
          size="sm"
          icon="i-heroicons-check"
          @click="handleSave"
        >
          Save token
        </UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const toast = useToast();
const { token, hasToken, isAuthModalOpen, saveToken, clearToken, closeAuthModal } = useApiToken();

const draftToken = ref('');

watch(isAuthModalOpen, (open) => {
  if (open) {
    draftToken.value = token.value;
  }
});

const modalUi = {
  content: 'max-w-md w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)]',
  header: 'shrink-0 relative items-start gap-3 p-3.5 sm:px-6 sm:py-4',
  wrapper: 'min-w-0 flex-1 pr-9',
  body: 'p-3.5 sm:p-6',
  footer: 'shrink-0 flex flex-wrap items-center justify-between gap-2 p-3 sm:px-6 sm:py-4 bg-elevated/40',
};

function handleSave() {
  saveToken(draftToken.value);
  closeAuthModal();
  toast.add({
    title: draftToken.value.trim() ? 'API token saved' : 'API token cleared',
    color: 'success',
  });
}

function handleClear() {
  clearToken();
  draftToken.value = '';
  closeAuthModal();
  toast.add({
    title: 'API token cleared',
    color: 'success',
  });
}
</script>
