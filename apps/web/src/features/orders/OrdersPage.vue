<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { useApi } from '@/api/client';
import { call } from '@/api/errors';
import ReceiptPanel from '@/components/ReceiptPanel.vue';
import StatusPanel from '@/components/StatusPanel.vue';
import { useFormat } from '@/composables/use-format';
import { useResource } from '@/composables/use-resource';

const SHORT_ID_LENGTH = 8;

const { t } = useI18n();
const route = useRoute();
const { money, date } = useFormat();

const orders = useResource(async () => (await call(useApi().GET('/api/cart/orders'))).data);
const justPlaced = computed(() =>
  typeof route.query.placed === 'string' ? route.query.placed : null,
);

onMounted(() => {
  void orders.load();
});
</script>

<template>
  <div class="flex flex-col gap-8">
    <h1 class="text-4xl font-extrabold sm:text-5xl">{{ t('orders.title') }}</h1>

    <p
      v-if="justPlaced && orders.status.value === 'ready'"
      class="font-semibold text-success"
      role="status"
    >
      {{ t('orders.justPlaced') }}
    </p>

    <p v-if="orders.status.value === 'loading'" aria-busy="true" class="text-fg-muted">
      {{ t('orders.loading') }}
    </p>

    <StatusPanel
      v-else-if="orders.status.value === 'error' || orders.status.value === 'not-found'"
      tone="error"
      :title="t('orders.error.title')"
      :body="t('orders.error.body')"
    >
      <button type="button" class="btn-primary" @click="orders.load()">
        {{ t('orders.error.retry') }}
      </button>
    </StatusPanel>

    <StatusPanel
      v-else-if="(orders.data.value ?? []).length === 0"
      :title="t('orders.empty.title')"
      :body="t('orders.empty.body')"
    >
      <RouterLink :to="{ name: 'catalog' }" class="btn-primary">{{
        t('orders.empty.action')
      }}</RouterLink>
    </StatusPanel>

    <ol v-else class="grid gap-8 md:grid-cols-2" data-testid="order-list">
      <li v-for="order in orders.data.value" :key="order.id">
        <ReceiptPanel as="article" :highlighted="order.id === justPlaced" data-testid="order">
          <header class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-lg font-bold">
              {{ t('orders.number', { id: order.id.slice(0, SHORT_ID_LENGTH) }) }}
            </h2>
            <p class="text-sm text-fg-muted">
              {{ t('orders.placedOn', { date: date(order.checkedOutAt ?? order.updatedAt) }) }}
            </p>
          </header>
          <ul class="flex flex-col gap-2 border-b border-dashed border-edge pb-4">
            <li
              v-for="item in order.items"
              :key="item.productId"
              class="flex justify-between gap-4 text-sm"
            >
              <span class="line-clamp-1">{{ item.quantity }} × {{ item.title }}</span>
              <span class="shrink-0 tabular-nums">{{ money(item.subtotal) }}</span>
            </li>
          </ul>
          <div class="flex items-baseline justify-between pt-4">
            <span class="text-fg-muted">{{ t('orders.items', order.totalQuantity) }}</span>
            <span class="font-display text-2xl font-extrabold tabular-nums">{{
              money(order.total)
            }}</span>
          </div>
        </ReceiptPanel>
      </li>
    </ol>
  </div>
</template>
