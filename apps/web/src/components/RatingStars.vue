<script setup lang="ts">
import AppIcon from './AppIcon.vue';

defineProps<{ rate: number; count: number }>();
</script>

<template>
  <span class="inline-flex items-center gap-1 text-sm text-fg-muted">
    <AppIcon name="star" class="fill-current text-amber-500" />
    <span aria-hidden="true">{{ $t('rating.short', { rate: rate.toFixed(1), count }) }}</span>
    <span class="sr-only">{{ $t('product.rating', { rate: rate.toFixed(1), count }) }}</span>
  </span>
</template>
