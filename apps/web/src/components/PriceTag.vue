<script setup lang="ts">
import type { Money } from '@/api/types';
import { useFormat } from '@/composables/use-format';

/** The store's hang tag: the one bold element of the design. */
withDefaults(defineProps<{ price: Money; size?: 'sm' | 'lg' }>(), { size: 'sm' });

const { money } = useFormat();
</script>

<template>
  <span class="price-tag" :class="`price-tag--${size}`" data-testid="price">{{
    money(price)
  }}</span>
</template>

<style scoped>
.price-tag {
  display: inline-flex;
  align-items: center;
  padding: 0.3em 0.75em 0.3em 1.7em;
  background: var(--color-tag);
  color: var(--color-ink);
  font-family: var(--font-display);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  white-space: nowrap;
  /* A tag shape with a real punched hole: the background shows through it. */
  clip-path: polygon(0.95em 0, 100% 0, 100% 100%, 0.95em 100%, 0 50%);
  -webkit-mask: radial-gradient(circle at 0.95em 50%, transparent 0.2em, #000 0.23em);
  mask: radial-gradient(circle at 0.95em 50%, transparent 0.2em, #000 0.23em);
  transform: rotate(-3deg);
}

.price-tag--sm {
  font-size: 1rem;
}

.price-tag--lg {
  font-size: 1.75rem;
}
</style>
