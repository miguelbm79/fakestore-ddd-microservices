<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { watch } from 'vue';

import AppFooter from '@/components/AppFooter.vue';
import AppHeader from '@/components/AppHeader.vue';
import ToastRegion from '@/components/ToastRegion.vue';
import { useDocumentTitle } from '@/composables/use-page-title';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';

const { isAuthenticated } = storeToRefs(useAuthStore());
const cart = useCartStore();

useDocumentTitle();

// The cart belongs to the signed-in customer: load it on sign-in, forget it on sign-out.
watch(
  isAuthenticated,
  (signedIn) => {
    if (signedIn) {
      cart.load().catch(() => undefined);
    } else {
      cart.reset();
    }
  },
  { immediate: true },
);
</script>

<template>
  <a
    href="#main"
    class="sr-only z-50 rounded-md bg-tag px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
    >{{ $t('app.skipToContent') }}</a
  >
  <AppHeader />
  <main id="main" tabindex="-1" class="mx-auto w-full max-w-6xl px-4 py-8 focus:outline-none">
    <RouterView />
  </main>
  <AppFooter />
  <ToastRegion />
</template>
