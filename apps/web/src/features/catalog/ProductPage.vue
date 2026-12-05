<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { useApi } from '@/api/client';
import { ApiError, call } from '@/api/errors';
import AppIcon from '@/components/AppIcon.vue';
import PriceTag from '@/components/PriceTag.vue';
import ProductImage from '@/components/ProductImage.vue';
import QuantityStepper from '@/components/QuantityStepper.vue';
import RatingStars from '@/components/RatingStars.vue';
import StatusPanel from '@/components/StatusPanel.vue';
import { usePageTitle } from '@/composables/use-page-title';
import { useResource } from '@/composables/use-resource';
import { categoryKey } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toasts';

const props = defineProps<{ id: number }>();

const { t, te } = useI18n();
const route = useRoute();
const { isAuthenticated } = storeToRefs(useAuthStore());
const cart = useCartStore();
const toasts = useToastStore();

const product = useResource(async () => {
  const { data } = await call(
    useApi().GET('/api/products/{id}', { params: { path: { id: props.id } } }),
  );
  return data;
});
watch(
  () => props.id,
  () => {
    void product.load();
  },
  { immediate: true },
);

usePageTitle(() => product.data.value?.title ?? null);

const quantity = ref(1);
const ruleError = ref<string | null>(null);
const categoryLabel = computed(() => {
  const category = product.data.value?.category ?? '';
  return te(categoryKey(category)) ? t(categoryKey(category)) : category;
});

async function addToCart(): Promise<void> {
  ruleError.value = null;
  try {
    await cart.add(props.id, quantity.value);
    toasts.notify('toast.added', 'success');
    quantity.value = 1;
  } catch (error) {
    // 422: a cart rule was broken (e.g. more than 10 units of this product in total).
    if (error instanceof ApiError && error.status === 422) {
      ruleError.value = t('product.limitNote');
    } else {
      toasts.notify('toast.actionFailed', 'error');
    }
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <RouterLink :to="{ name: 'catalog' }" class="btn-quiet self-start text-sm">
      <AppIcon name="back" />
      {{ t('product.back') }}
    </RouterLink>

    <div
      v-if="product.status.value === 'loading'"
      aria-busy="true"
      class="grid gap-10 md:grid-cols-2"
    >
      <span class="sr-only">{{ t('product.loading') }}</span>
      <div class="aspect-square animate-pulse rounded-lg bg-sunken" aria-hidden="true" />
    </div>

    <StatusPanel
      v-else-if="product.status.value === 'not-found'"
      :level="1"
      :title="t('product.notFound.title')"
      :body="t('product.notFound.body')"
    >
      <RouterLink :to="{ name: 'catalog' }" class="btn-primary">{{
        t('product.notFound.action')
      }}</RouterLink>
    </StatusPanel>

    <StatusPanel
      v-else-if="product.status.value === 'error'"
      tone="error"
      :level="1"
      :title="t('catalog.error.title')"
      :body="t('catalog.error.body')"
    >
      <button type="button" class="btn-primary" @click="product.load()">
        {{ t('catalog.error.retry') }}
      </button>
    </StatusPanel>

    <article v-else-if="product.data.value" class="grid gap-10 md:grid-cols-2 md:gap-14">
      <ProductImage :src="product.data.value.image" :alt="product.data.value.title" eager />

      <div class="flex flex-col items-start gap-5">
        <RouterLink
          :to="{ name: 'catalog', query: { category: product.data.value.category } }"
          class="text-sm font-semibold text-fg-muted hover:text-fg hover:underline"
        >
          {{ categoryLabel }}
        </RouterLink>
        <h1 class="text-3xl font-extrabold leading-tight sm:text-4xl">
          {{ product.data.value.title }}
        </h1>
        <RatingStars
          :rate="product.data.value.rating.rate"
          :count="product.data.value.rating.count"
        />
        <PriceTag :price="product.data.value.price" size="lg" class="my-2" />

        <div v-if="isAuthenticated" class="flex flex-wrap items-center gap-3">
          <QuantityStepper
            v-model="quantity"
            :label="t('product.quantity')"
            :decrease-label="t('cart.decrease', { title: product.data.value.title })"
            :increase-label="t('cart.increase', { title: product.data.value.title })"
            :disabled="cart.busy"
          />
          <button type="button" class="btn-primary" :disabled="cart.busy" @click="addToCart">
            <AppIcon name="cart" />
            {{ cart.busy ? t('product.adding') : t('product.add') }}
          </button>
        </div>
        <RouterLink
          v-else
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          class="btn-primary"
        >
          {{ t('product.signInToBuy') }}
        </RouterLink>
        <p v-if="ruleError" class="text-sm font-semibold text-alert" role="alert">
          {{ ruleError }}
        </p>

        <p class="max-w-prose leading-relaxed text-fg-muted">
          {{ product.data.value.description }}
        </p>
      </div>
    </article>
  </div>
</template>
