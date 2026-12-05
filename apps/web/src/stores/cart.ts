import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

import { useApi } from '@/api/client';
import { ApiError, call } from '@/api/errors';
import type { Cart } from '@/api/types';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The server owns the cart (ADR 0010): every change is sent to the cart service and the
 * store keeps the cart it answers with. Business rules are never duplicated here.
 */
export const useCartStore = defineStore('cart', () => {
  const cart = ref<Cart | null>(null);
  const status = ref<LoadStatus>('idle');
  /** True while a change is being sent, to disable the controls. */
  const busy = ref(false);

  const itemCount = computed(() => cart.value?.totalQuantity ?? 0);
  const isEmpty = computed(() => (cart.value?.items.length ?? 0) === 0);

  async function load(): Promise<void> {
    status.value = 'loading';
    try {
      const { data } = await call(useApi().GET('/api/cart'));
      cart.value = data;
      status.value = 'ready';
    } catch (error) {
      if (error instanceof ApiError && error.isNotFound) {
        // No active cart yet: the first product added creates one.
        cart.value = null;
        status.value = 'ready';
        return;
      }
      status.value = 'error';
      throw error;
    }
  }

  /**
   * Runs a change. On 409 (the cart changed elsewhere, or was checked out in another tab)
   * the cart is reloaded so the screen shows the truth, and the error is passed on.
   */
  async function change(request: () => Promise<{ data: Cart }>): Promise<Cart> {
    busy.value = true;
    try {
      const { data } = await request();
      cart.value = data;
      return data;
    } catch (error) {
      if (error instanceof ApiError && error.isConflict) {
        await load().catch(() => undefined);
      }
      throw error;
    } finally {
      busy.value = false;
    }
  }

  const add = (productId: number, quantity: number): Promise<Cart> =>
    change(() => call(useApi().POST('/api/cart/items', { body: { productId, quantity } })));

  const setQuantity = (productId: number, quantity: number): Promise<Cart> =>
    change(() =>
      call(
        useApi().PATCH('/api/cart/items/{productId}', {
          params: { path: { productId } },
          body: { quantity },
        }),
      ),
    );

  const remove = (productId: number): Promise<Cart> =>
    change(() =>
      call(useApi().DELETE('/api/cart/items/{productId}', { params: { path: { productId } } })),
    );

  const clear = (): Promise<Cart> => change(() => call(useApi().DELETE('/api/cart/items')));

  /** Returns the order; the next product added starts a new cart. */
  async function checkout(): Promise<Cart> {
    const order = await change(() => call(useApi().POST('/api/cart/checkout')));
    cart.value = null;
    return order;
  }

  function reset(): void {
    cart.value = null;
    status.value = 'idle';
  }

  return {
    cart,
    status,
    busy,
    itemCount,
    isEmpty,
    load,
    add,
    setQuantity,
    remove,
    clear,
    checkout,
    reset,
  };
});
