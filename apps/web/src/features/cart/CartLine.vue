<script setup lang="ts">
import { useI18n } from 'vue-i18n';

import type { CartItem } from '@/api/types';
import AppIcon from '@/components/AppIcon.vue';
import ProductImage from '@/components/ProductImage.vue';
import QuantityStepper from '@/components/QuantityStepper.vue';
import { useFormat } from '@/composables/use-format';

defineProps<{ item: CartItem; busy: boolean }>();
const emit = defineEmits<{ quantity: [value: number]; remove: [] }>();

const { t } = useI18n();
const { money } = useFormat();
</script>

<template>
  <li
    class="grid grid-cols-[5rem_1fr] gap-4 border-b border-edge py-5 sm:grid-cols-[6rem_1fr_auto]"
    data-testid="cart-line"
  >
    <ProductImage :src="item.image" alt="" class="!p-2" />
    <div class="flex flex-col gap-2">
      <RouterLink
        :to="{ name: 'product', params: { id: item.productId } }"
        class="font-semibold hover:underline"
      >
        {{ item.title }}
      </RouterLink>
      <p class="text-sm text-fg-muted">
        {{ t('cart.unitPrice', { price: money(item.unitPrice) }) }}
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <QuantityStepper
          :model-value="item.quantity"
          :label="t('product.quantity')"
          :decrease-label="t('cart.decrease', { title: item.title })"
          :increase-label="t('cart.increase', { title: item.title })"
          :disabled="busy"
          @update:model-value="emit('quantity', $event)"
        />
        <button
          type="button"
          class="btn-quiet text-sm"
          :aria-label="t('cart.removeLabel', { title: item.title })"
          :disabled="busy"
          @click="emit('remove')"
        >
          <AppIcon name="trash" />
          {{ t('cart.remove') }}
        </button>
      </div>
    </div>
    <p
      class="col-start-2 font-display text-lg font-bold tabular-nums sm:col-start-3 sm:text-right"
      data-testid="line-subtotal"
    >
      {{ money(item.subtotal) }}
    </p>
  </li>
</template>
