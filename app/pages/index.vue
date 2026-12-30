<template>
  <UContainer class="py-8 sm:py-12 md:py-20">
    <div class="max-w-3xl">
      <h1 class="text-3xl md:text-4xl font-bold text-highlighted tracking-tight">
        Notification history for your homelab
      </h1>
      <p class="text-lg text-muted mt-3 max-w-xl">
        AuditArr catches every notification your *arr apps send and keeps them.
        Searchable, filterable, and yours.
      </p>

      <div class="flex flex-wrap gap-3 mt-6">
        <UButton to="/messages" size="lg" icon="i-heroicons-inbox">
          View Messages
        </UButton>
        <UButton
          size="lg"
          variant="outline"
          color="neutral"
          icon="i-lucide-terminal"
          @click="copyCurl"
        >
          {{ copied ? 'Copied' : 'Try it now' }}
        </UButton>
      </div>
    </div>

    <!-- Terminal-style code block -->
    <div class="mt-10 max-w-2xl">
      <div class="bg-elevated rounded-md border border-muted overflow-hidden">
        <div class="flex items-center justify-between gap-2 px-4 py-2 border-b border-muted">
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-red-400" />
            <span class="w-2.5 h-2.5 rounded-full bg-yellow-400" />
            <span class="w-2.5 h-2.5 rounded-full bg-green-400" />
            <span class="text-xs text-dimmed ml-2 font-mono">terminal</span>
          </div>
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            :icon="copied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
            :aria-label="copied ? 'Copied curl command' : 'Copy curl command'"
            @click="copyCurl"
          >
            {{ copied ? 'Copied' : 'Copy' }}
          </UButton>
        </div>
        <pre class="p-3 sm:p-4 text-xs sm:text-sm font-mono text-default overflow-x-auto"><code><span class="text-dimmed"># Send a notification</span>
curl -d <span class="text-primary">"Server backup complete"</span> \
     -H <span class="text-primary">"Title: Backup"</span> \
     -H <span class="text-primary">"Priority: high"</span> \
     -H <span class="text-primary">"Tags: backup,success"</span> \
     http://localhost:3000/api/system

<span class="text-dimmed"># It shows up instantly</span>
<span class="text-secondary">→</span> open http://localhost:3000/messages</code></pre>
      </div>
    </div>

    <!-- Inline features, not card grid -->
    <div class="mt-12 max-w-2xl space-y-6">
      <div class="flex gap-4">
        <UIcon name="i-heroicons-bell" class="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
        <div>
          <h3 class="font-medium text-highlighted">Drop-in ntfy.sh &amp; native webhooks</h3>
          <p class="text-sm text-muted mt-1">
            Point ntfy clients at <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/{topic}</code>
            (or <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api</code> for root JSON publish),
            or configure native webhooks at
            <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/webhooks/sonarr</code>,
            <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/webhooks/radarr</code>,
            <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/webhooks/prowlarr</code>,
            <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/webhooks/zerobyte</code>,
            <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/webhooks/portabase</code>, and
            <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">/api/webhooks/shelfmark</code>
            (or root <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">POST /</code> for Apprise <code class="font-mono text-default bg-elevated px-1 rounded break-all sm:break-normal">ntfy://</code>)
            for automatic posters, indexer details, backup summaries, database events, book requests, and IMDb/TMDb/TVDb links.
          </p>
        </div>
      </div>

      <div class="flex gap-4">
        <UIcon name="i-heroicons-archive-box" class="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
        <div>
          <h3 class="font-medium text-highlighted">Nothing gets lost</h3>
          <p class="text-sm text-muted mt-1">
            Every message lands in SQLite with full metadata — title, priority, tags,
            actions, and rich *arr fields like quality, release group, and indexer.
          </p>
        </div>
      </div>

      <div class="flex gap-4">
        <UIcon name="i-heroicons-funnel" class="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
        <div>
          <h3 class="font-medium text-highlighted">Find what you need</h3>
          <p class="text-sm text-muted mt-1">
            Filter by topic, search message content, or narrow by date range.
            Click any row for the full detail view with images and action buttons.
          </p>
        </div>
      </div>
    </div>

    <!-- Interactive setup panel -->
    <div class="mt-12 max-w-3xl">
      <IntegrationsPanel />
    </div>
  </UContainer>
</template>

<script setup lang="ts">
useSeoMeta({
  title: 'AuditArr — Notification Audit Trail',
  description: 'Persistent notification history for Sonarr, Radarr, Prowlarr, Zerobyte, Portabase, Shelfmark, and ntfy.sh-compatible apps.',
});

const copied = ref(false);

async function copyCurl() {
  try {
    await navigator.clipboard.writeText(
      'curl -d "Hello AuditArr" http://localhost:3000/api/test',
    );
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
  }
  catch {
    // Clipboard not available in non-secure context
  }
}
</script>
