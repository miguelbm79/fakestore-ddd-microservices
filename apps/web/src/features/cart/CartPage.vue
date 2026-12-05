<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { ApiError } from '@/api/errors';
import ReceiptPanel from '@/components/ReceiptPanel.vue';
import StatusPanel from '@/components/StatusPanel.vue';
import { useFormat } from '@/composables/use-format';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toasts';

import CartLine from './CartLine.vue';

const { t } = useI18n();
const router = useRouter();
const store = useCartStore();
const { cart, status, busy, isEmpty } = storeToRefs(store);
const toasts = useToastStore();
const { money } = useFormat();

onMounted(() => {
  // The app loads the cart on sign-in; load here only if that has not started or failed.
  if (status.value === 'idle' || status.value === 'error') {
    void store.load().catch(() => undefined);
  }
});

/** Every change goes through here: a 409 means the cart changed elsewhere and was reloaded. */
async function run(change: () => Promise<unknown>): Promise<void> {
  try {
    await change();
  } catch (error) {
    const key =
      error instanceof ApiError && error.isConflict ? 'cart.conflict' : 'toast.actionFailed';
    toasts.notify(key, 'error');
  }
}

async function checkout(): Promise<void> {
  await run(async () => {
    const order = await store.checkout();
    toasts.notify('toast.orderPlaced', 'success');
    await router.push({ name: 'orders', query: { placed: order.id } });
  });
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <h1 class="text-4xl font-extrabold sm:text-5xl">{{ t('cart.title') }}</h1>

    <p v-if="status === 'loading' || status === 'idle'" aria-busy="true" class="text-fg-muted">
      {{ t('cart.loading') }}
    </p>

    <StatusPanel
      v-else-if="status === 'error'"
      tone="error"
      :title="t('cart.error.title')"
      :body="t('cart.error.body')"
    >
      <button type="button" class="btn-primary" @click="store.load().catch(() => undefined)">
        {{ t('cart.error.retry') }}
      </button>
    </StatusPanel>

    <StatusPanel
      v-else-if="!cart || isEmpty"
      :title="t('cart.empty.title')"
      :body="t('cart.empty.body')"
    >
      <RouterLink :to="{ name: 'catalog' }" class="btn-primary">{{
        t('cart.empty.action')
      }}</RouterLink>
    </StatusPanel>

    <div v-else class="grid items-start gap-10 lg:grid-cols-[1fr_22rem]">
      <ul class="border-t border-edge">
        <CartLine
          v-for="item in cart.items"
          :key="item.productId"
          :item="item"
          :busy="busy"
          @quantity="run(() => store.setQuantity(item.productId, $event))"
          @remove="run(() => store.remove(item.productId))"
        />
      </ul>

      <ReceiptPanel as="aside" class="lg:sticky lg:top-24" :aria-label="t('cart.summary')">
        <h2 class="mb-4 text-xl font-bold">{{ t('cart.summary') }}</h2>
        <dl class="flex flex-col gap-2 border-b border-dashed border-edge pb-4">
          <div class="flex justify-between text-fg-muted">
            <dt>{{ t('cart.items', cart.totalQuantity) }}</dt>
            <dd class="tabular-nums">{{ money(cart.total) }}</dd>
          </div>
        </dl>
        <div class="flex items-baseline justify-between py-4">
          <span class="font-semibold">{{ t('cart.total') }}</span>
          <span
            class="font-display text-3xl font-extrabold tabular-nums"
            data-testid="cart-total"
            >{{ money(cart.total) }}</span
          >
        </div>
        <div class="flex flex-col gap-2">
          <button type="button" class="btn-primary w-full" :disabled="busy" @click="checkout">
            {{ busy ? t('cart.checkingOut') : t('cart.checkout') }}
          </button>
          <button
            type="button"
            class="btn-quiet self-center text-sm"
            :disabled="busy"
            @click="run(() => store.clear())"
          >
            {{ t('cart.clear') }}
          </button>
        </div>
      </ReceiptPanel>
    </div>
  </div>
</template>
