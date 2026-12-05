<script setup lang="ts">
import { useI18n } from 'vue-i18n';

import type { Product } from '@/api/types';
import PriceTag from '@/components/PriceTag.vue';
import ProductImage from '@/components/ProductImage.vue';
import RatingStars from '@/components/RatingStars.vue';
import { categoryKey } from '@/i18n';

defineProps<{ product: Product }>();

const { t, te } = useI18n();
const categoryLabel = (category: string): string =>
  te(categoryKey(category)) ? t(categoryKey(category)) : category;
</script>

<template>
  <!-- One link per card (the title); its ::after covers the card so the whole card is clickable. -->
  <article class="group relative flex flex-col gap-3" data-testid="product-card">
    <div class="relative">
      <ProductImage :src="product.image" alt="" />
      <PriceTag :price="product.price" class="absolute -left-2 top-4" />
    </div>
    <div class="flex flex-col gap-1 px-1">
      <p class="text-sm text-fg-muted">{{ categoryLabel(product.category) }}</p>
      <h2 class="line-clamp-2 font-sans text-base font-semibold tracking-normal">
        <RouterLink
          :to="{ name: 'product', params: { id: product.id } }"
          class="after:absolute after:inset-0 after:rounded-lg group-hover:underline"
        >
          {{ product.title }}
        </RouterLink>
      </h2>
      <RatingStars :rate="product.rating.rate" :count="product.rating.count" />
    </div>
  </article>
</template>
