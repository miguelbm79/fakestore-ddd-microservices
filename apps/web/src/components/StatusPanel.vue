<script setup lang="ts">
/** Empty, error and not-found states: say what happened and offer the next step. */
withDefaults(
  defineProps<{
    title: string;
    body: string;
    tone?: 'neutral' | 'error';
    /** 1 when the panel is the whole page (it then holds the page's only h1). */
    level?: 1 | 2;
  }>(),
  { tone: 'neutral', level: 2 },
);
</script>

<template>
  <section
    class="mx-auto flex max-w-md flex-col items-center gap-3 rounded-lg border border-dashed border-edge px-6 py-12 text-center"
    :role="tone === 'error' ? 'alert' : undefined"
  >
    <component
      :is="`h${level}`"
      class="text-2xl font-bold"
      :class="tone === 'error' ? 'text-alert' : ''"
      >{{ title }}</component
    >
    <p class="text-fg-muted">{{ body }}</p>
    <div class="mt-2"><slot /></div>
  </section>
</template>
