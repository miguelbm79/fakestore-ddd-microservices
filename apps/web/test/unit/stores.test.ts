import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toasts';

import { cart, cartItem, loginResult, problem, USER } from '../helpers/fixtures';
import { setupStores, signIn } from '../helpers/render';
import { apiUrl, http, HttpResponse, PROBLEM_HEADERS, server } from '../helpers/server';

describe('auth store', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('signs in, keeps the token for the tab and restores it after a reload', async () => {
    server.use(
      http.post(apiUrl('/api/auth/login'), () => HttpResponse.json({ data: loginResult() })),
    );
    setupStores();
    const auth = useAuthStore();

    await auth.login('mor_2314', '83r5^_');

    expect(auth.isAuthenticated).toBe(true);
    expect(auth.user).toEqual(USER);
    setupStores();
    expect(useAuthStore().token).toBe('header.payload.signature');
  });

  it('ignores an expired saved session', () => {
    signIn(-1);
    setupStores();

    expect(useAuthStore().isAuthenticated).toBe(false);
  });

  it('ends the session when the token expires and says why', () => {
    signIn(60_000);
    setupStores();
    const auth = useAuthStore();

    vi.advanceTimersByTime(60_000);

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.lastEnd).toBe('expired');
    expect(sessionStorage.getItem('fakestore.session')).toBeNull();
  });

  it('signs out', () => {
    signIn();
    setupStores();
    const auth = useAuthStore();

    auth.logout();

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.lastEnd).toBe('signed-out');
  });
});

describe('cart store', () => {
  beforeEach(() => {
    signIn();
    setupStores();
  });

  it('treats "no active cart" (404) as an empty cart, not an error', async () => {
    server.use(
      http.get(apiUrl('/api/cart'), () =>
        HttpResponse.json(problem(404, 'NOT_FOUND'), { status: 404, headers: PROBLEM_HEADERS }),
      ),
    );
    const store = useCartStore();

    await store.load();

    expect(store.status).toBe('ready');
    expect(store.cart).toBeNull();
    expect(store.itemCount).toBe(0);
    expect(store.isEmpty).toBe(true);
  });

  it('keeps the cart the server answers with after each change', async () => {
    server.use(
      http.post(apiUrl('/api/cart/items'), () =>
        HttpResponse.json({ data: cart([cartItem(1, 2)]) }),
      ),
      http.patch(apiUrl('/api/cart/items/1'), () =>
        HttpResponse.json({ data: cart([cartItem(1, 5)]) }),
      ),
      http.delete(apiUrl('/api/cart/items/1'), () => HttpResponse.json({ data: cart([]) })),
      http.delete(apiUrl('/api/cart/items'), () => HttpResponse.json({ data: cart([]) })),
    );
    const store = useCartStore();

    await store.add(1, 2);
    expect(store.itemCount).toBe(2);
    await store.setQuantity(1, 5);
    expect(store.itemCount).toBe(5);
    await store.remove(1);
    expect(store.isEmpty).toBe(true);
    await store.clear();
    expect(store.busy).toBe(false);
  });

  it('returns the order on checkout and starts over with no cart', async () => {
    const order = cart([cartItem(1, 1)], {
      status: 'CHECKED_OUT',
      checkedOutAt: '2026-12-05T16:00:00.000Z',
    });
    server.use(http.post(apiUrl('/api/cart/checkout'), () => HttpResponse.json({ data: order })));
    const store = useCartStore();

    await expect(store.checkout()).resolves.toEqual(order);
    expect(store.cart).toBeNull();
  });

  it('reloads the cart when another tab changed it (409)', async () => {
    server.use(
      http.patch(apiUrl('/api/cart/items/1'), () =>
        HttpResponse.json(problem(409, 'CONFLICT'), { status: 409, headers: PROBLEM_HEADERS }),
      ),
      http.get(apiUrl('/api/cart'), () => HttpResponse.json({ data: cart([cartItem(1, 7)]) })),
    );
    const store = useCartStore();

    await expect(store.setQuantity(1, 2)).rejects.toMatchObject({ status: 409 });
    expect(store.itemCount).toBe(7);
  });

  it('reports other load failures', async () => {
    server.use(
      http.get(apiUrl('/api/cart'), () =>
        HttpResponse.json(problem(503, 'UPSTREAM_UNAVAILABLE'), {
          status: 503,
          headers: PROBLEM_HEADERS,
        }),
      ),
    );
    const store = useCartStore();

    await expect(store.load()).rejects.toMatchObject({ status: 503 });
    expect(store.status).toBe('error');
    store.reset();
    expect(store.status).toBe('idle');
  });
});

describe('toast store', () => {
  it('shows a message and dismisses it automatically', () => {
    vi.useFakeTimers();
    setupStores();
    const toasts = useToastStore();

    toasts.notify('toast.added', 'success');
    expect(toasts.toasts).toHaveLength(1);
    vi.advanceTimersByTime(5_000);

    expect(toasts.toasts).toHaveLength(0);
    vi.useRealTimers();
  });
});
