<script setup lang="ts">
import { storeToRefs } from 'pinia';

import { useToastStore } from '@/stores/toasts';

import AppIcon from './AppIcon.vue';

const store = useToastStore();
const { toasts } = storeToRefs(store);
</script>

<template>
  <!-- Always in the DOM so screen readers announce new messages (aria-live). -->
  <div
    class="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex flex-col items-center gap-2 px-4"
    role="status"
    aria-live="polite"
  >
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="pointer-events-auto flex max-w-md items-center gap-3 rounded-md border px-4 py-3 shadow-lg"
      :class="{
        'border-edge bg-ink text-white dark:bg-surface dark:text-fg': toast.tone === 'info',
        'border-transparent bg-tag text-ink': toast.tone === 'success',
        'border-alert bg-surface text-alert': toast.tone === 'error',
      }"
      data-testid="toast"
    >
      <span>{{ $t(toast.key, toast.params) }}</span>
      <button
        type="button"
        class="rounded p-1 opacity-80 hover:opacity-100"
        :aria-label="$t('toast.dismiss')"
        @click="store.dismiss(toast.id)"
      >
        <AppIcon name="close" />
      </button>
    </div>
  </div>
</template>
