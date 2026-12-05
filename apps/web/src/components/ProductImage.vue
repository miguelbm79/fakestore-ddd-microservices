<script setup lang="ts">
import { ref } from 'vue';

import AppIcon from './AppIcon.vue';

/** Product photos come from Fake Store on white backgrounds, so they sit on a white panel in both themes. */
defineProps<{ src: string; alt: string; eager?: boolean }>();

const failed = ref(false);
</script>

<template>
  <div class="flex aspect-square items-center justify-center rounded-lg bg-white p-6">
    <img
      v-if="!failed"
      :src="src"
      :alt="alt"
      :loading="eager ? 'eager' : 'lazy'"
      decoding="async"
      class="h-full w-full object-contain"
      @error="failed = true"
    />
    <span
      v-else
      class="flex flex-col items-center gap-2 text-center text-sm text-slate-500"
      :role="alt ? 'img' : undefined"
      :aria-label="alt || undefined"
      :aria-hidden="alt ? undefined : 'true'"
    >
      <AppIcon name="tag" class="text-3xl" />
    </span>
  </div>
</template>
