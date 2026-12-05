<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import { useApi } from '@/api/client';
import { call } from '@/api/errors';
import type { Product } from '@/api/types';
import StatusPanel from '@/components/StatusPanel.vue';
import { useResource } from '@/composables/use-resource';
import { categoryKey } from '@/i18n';

import {
  applyFilters,
  DEFAULT_FILTERS,
  parseFilters,
  priceCeiling,
  toQuery,
  type CatalogFilters,
} from './catalog-filters';
import CatalogFiltersPanel from './CatalogFilters.vue';
import ProductCard from './ProductCard.vue';

const { t, te } = useI18n();
const route = useRoute();
const router = useRouter();

const filters = computed(() => parseFilters(route.query));

const categories = useResource(async () => (await call(useApi().GET('/api/categories'))).data);
const products = useResource<readonly Product[]>(async () => {
  const category = filters.value.category;
  const { data } = category
    ? await call(
        useApi().GET('/api/categories/{category}/products', { params: { path: { category } } }),
      )
    : await call(useApi().GET('/api/products'));
  return data;
});

const visible = computed(() => applyFilters(products.data.value ?? [], filters.value));
const ceiling = computed(() => priceCeiling(products.data.value ?? []));
const heading = computed(() => {
  const category = filters.value.category;
  if (!category) {
    return t('catalog.title');
  }
  return te(categoryKey(category)) ? t(categoryKey(category)) : category;
});

function applyChange(next: CatalogFilters): void {
  void router.replace({ query: toQuery(next) });
}

onMounted(() => {
  void categories.load();
});
watch(
  () => filters.value.category,
  () => {
    void products.load();
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex flex-col gap-8">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h1 class="text-4xl font-extrabold sm:text-5xl">{{ heading }}</h1>
      <p v-if="products.status.value === 'ready'" class="text-fg-muted" data-testid="product-count">
        {{ t('catalog.count', visible.length) }}
      </p>
    </div>

    <CatalogFiltersPanel
      :filters="filters"
      :categories="categories.data.value ?? []"
      :ceiling="ceiling"
      @change="applyChange"
    />

    <div
      v-if="products.status.value === 'loading'"
      aria-busy="true"
      class="grid grid-cols-2 gap-6 md:grid-cols-3 xl:grid-cols-4"
    >
      <span class="sr-only">{{ t('catalog.loading') }}</span>
      <div
        v-for="n in 8"
        :key="n"
        class="aspect-square animate-pulse rounded-lg bg-sunken"
        aria-hidden="true"
      />
    </div>

    <StatusPanel
      v-else-if="products.status.value === 'error' || products.status.value === 'not-found'"
      tone="error"
      :title="t('catalog.error.title')"
      :body="t('catalog.error.body')"
    >
      <button type="button" class="btn-primary" @click="products.load()">
        {{ t('catalog.error.retry') }}
      </button>
    </StatusPanel>

    <StatusPanel
      v-else-if="visible.length === 0"
      :title="t('catalog.empty.title')"
      :body="t('catalog.empty.body')"
    >
      <button type="button" class="btn-secondary" @click="applyChange(DEFAULT_FILTERS)">
        {{ t('catalog.empty.action') }}
      </button>
    </StatusPanel>

    <ul
      v-else
      class="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 xl:grid-cols-4"
      data-testid="product-grid"
    >
      <li v-for="product in visible" :key="product.id">
        <ProductCard :product="product" />
      </li>
    </ul>
  </div>
</template>
