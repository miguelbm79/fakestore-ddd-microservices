<script setup lang="ts">
/** A paper receipt with a torn, zigzag bottom edge: used for the order summary and past orders. */
withDefaults(defineProps<{ as?: 'section' | 'article' | 'aside'; highlighted?: boolean }>(), {
  as: 'section',
  highlighted: false,
});
</script>

<template>
  <component :is="as" class="receipt" :class="{ 'receipt--highlighted': highlighted }">
    <slot />
  </component>
</template>

<style scoped>
.receipt {
  --tooth: 10px;
  padding: 1.5rem 1.5rem calc(1.5rem + var(--tooth));
  background: var(--surface);
  border: 1px solid var(--edge);
  border-bottom: 0;
  -webkit-mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% /
    calc(var(--tooth) * 2) 100%;
  mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% /
    calc(var(--tooth) * 2) 100%;
}

.receipt--highlighted {
  background: color-mix(in srgb, var(--color-tag) 22%, var(--surface));
}
</style>
