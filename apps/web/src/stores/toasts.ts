import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastTone = 'info' | 'success' | 'error';

export interface Toast {
  readonly id: number;
  /** Translation key, translated when shown: stores stay independent of the UI language. */
  readonly key: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly tone: ToastTone;
}

const AUTO_DISMISS_MS = 5_000;

/** Short status messages, announced to screen readers by ToastRegion (aria-live). */
export const useToastStore = defineStore('toasts', () => {
  const toasts = ref<Toast[]>([]);
  let nextId = 1;

  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  function notify(
    key: string,
    tone: ToastTone = 'info',
    params: Record<string, unknown> = {},
  ): void {
    const toast: Toast = { id: nextId++, key, params, tone };
    toasts.value = [...toasts.value, toast];
    setTimeout(() => {
      dismiss(toast.id);
    }, AUTO_DISMISS_MS);
  }

  return { toasts, notify, dismiss };
});
