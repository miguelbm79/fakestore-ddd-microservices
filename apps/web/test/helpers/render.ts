import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { createMemoryHistory, type Router } from 'vue-router';
import { expect, vi } from 'vitest';

import { configureApi } from '@/api/client';
import App from '@/App.vue';
import { i18n } from '@/i18n';
import { createAppRouter } from '@/router';
import { useAuthStore } from '@/stores/auth';

import { USER } from './fixtures';

/** Saves a valid session, as if the user had signed in before the page loaded. */
export function signIn(expiresInMs = 15 * 60_000): void {
  sessionStorage.setItem(
    'fakestore.session',
    JSON.stringify({
      accessToken: 'header.payload.signature',
      expiresAt: Date.now() + expiresInMs,
      user: USER,
    }),
  );
}

/** Fresh Pinia with the API client wired to its auth store, like main.ts does. */
export function setupStores(): Pinia {
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuthStore();
  configureApi({
    getToken: () => auth.token,
    onUnauthorized: () => {
      auth.expire();
    },
  });
  return pinia;
}

export interface RenderedApp {
  readonly wrapper: VueWrapper;
  readonly router: Router;
  readonly pinia: Pinia;
}

/** Mounts the whole app (header, page, toasts) at a path and waits for the page's requests. */
export async function renderApp(path: string): Promise<RenderedApp> {
  const pinia = setupStores();
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  await router.isReady();
  const wrapper = mount(App, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  });
  await settle();
  return { wrapper, router, pinia };
}

/** Lets pending requests, promises and re-renders finish. */
export async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

/**
 * Waits for a navigation started by the page itself (after a login or a checkout). The next page
 * is lazy-loaded, and the first import of a module takes real time, so a fixed wait would be flaky.
 */
export async function waitForRoute(router: Router, path: string): Promise<void> {
  await vi.waitFor(() => {
    expect(router.currentRoute.value.path).toBe(path);
  });
  await settle();
}
