<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { useFormat } from '@/composables/use-format';
import { categoryKey } from '@/i18n';

import {
  DEFAULT_FILTERS,
  hasActiveFilters,
  SORT_OPTIONS,
  type CatalogFilters,
  type SortOption,
} from './catalog-filters';

const props = defineProps<{
  filters: CatalogFilters;
  categories: readonly string[];
  /** Highest value of the price slider. */
  ceiling: number;
}>();

const emit = defineEmits<{ change: [filters: CatalogFilters] }>();

const { t, te } = useI18n();
const { amount } = useFormat();

const SORT_LABELS: Record<SortOption, string> = {
  featured: 'catalog.filters.sortFeatured',
  'price-asc': 'catalog.filters.sortPriceAsc',
  'price-desc': 'catalog.filters.sortPriceDesc',
  rating: 'catalog.filters.sortRating',
};

// The slider shows its value while dragging and updates the URL when released.
const draftPrice = ref(props.filters.maxPrice ?? props.ceiling);
watch(
  () => [props.filters.maxPrice, props.ceiling] as const,
  ([maxPrice, ceiling]) => {
    draftPrice.value = maxPrice ?? ceiling;
  },
);

// Read aloud by screen readers as the slider's value ("Up to $60.00"), instead of a bare number.
const priceText = computed(() =>
  draftPrice.value >= props.ceiling
    ? t('catalog.filters.anyPrice')
    : t('catalog.filters.upTo', { price: amount(draftPrice.value) }),
);

function categoryLabel(category: string): string {
  const key = categoryKey(category);
  return te(key) ? t(key) : category;
}

function update(patch: Partial<CatalogFilters>): void {
  emit('change', { ...props.filters, ...patch });
}

function commitPrice(): void {
  update({ maxPrice: draftPrice.value >= props.ceiling ? null : draftPrice.value });
}
</script>

<template>
  <section :aria-label="t('catalog.filters.label')" class="flex flex-col gap-5">
    <fieldset>
      <legend class="mb-2 text-sm font-semibold text-fg-muted">
        {{ t('catalog.filters.category') }}
      </legend>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="chip"
          :aria-pressed="filters.category === null"
          @click="update({ category: null })"
        >
          {{ t('catalog.filters.all') }}
        </button>
        <button
          v-for="category in categories"
          :key="category"
          type="button"
          class="chip"
          :aria-pressed="filters.category === category"
          @click="update({ category })"
        >
          {{ categoryLabel(category) }}
        </button>
      </div>
    </fieldset>

    <div class="flex flex-wrap items-end gap-x-8 gap-y-4">
      <label class="flex flex-col gap-1 text-sm font-semibold text-fg-muted">
        {{ t('catalog.filters.sort') }}
        <select
          class="field w-56 font-normal"
          :value="filters.sort"
          data-testid="sort"
          @change="update({ sort: ($event.target as HTMLSelectElement).value as SortOption })"
        >
          <option v-for="option in SORT_OPTIONS" :key="option" :value="option">
            {{ t(SORT_LABELS[option]) }}
          </option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-sm font-semibold text-fg-muted">
        <span>
          {{ t('catalog.filters.maxPrice') }}:
          <span class="text-fg" data-testid="max-price-value">{{ priceText }}</span>
        </span>
        <input
          v-model.number="draftPrice"
          type="range"
          class="w-56 accent-ink dark:accent-tag"
          :min="10"
          :max="ceiling"
          :step="10"
          :aria-valuetext="priceText"
          data-testid="max-price"
          @change="commitPrice"
        />
      </label>

      <button
        v-if="hasActiveFilters(filters)"
        type="button"
        class="btn-quiet text-sm"
        @click="emit('change', DEFAULT_FILTERS)"
      >
        {{ t('catalog.filters.clear') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.chip {
  border: 1px solid var(--edge);
  border-radius: 9999px;
  padding: 0.375rem 0.9rem;
  font-weight: 600;
  color: var(--fg);
  background: var(--surface);
}

.chip:hover {
  background: var(--sunken);
}

.chip[aria-pressed='true'] {
  border-color: var(--color-ink);
  background: var(--color-tag);
  color: var(--color-ink);
}
</style>
