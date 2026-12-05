import {
  createRouter,
  createWebHistory,
  type RouteLocationRaw,
  type RouteRecordRaw,
  type RouterHistory,
} from 'vue-router';

import { useAuthStore } from '@/stores/auth';

declare module 'vue-router' {
  interface RouteMeta {
    /** Translation key of the page title. */
    titleKey?: string;
    requiresAuth?: boolean;
    guestOnly?: boolean;
  }
}

// Pages are loaded on demand: the catalog does not download the cart's code.
export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'catalog',
    component: () => import('@/features/catalog/CatalogPage.vue'),
    meta: { titleKey: 'catalog.title' },
  },
  {
    path: '/products/:id(\\d+)',
    name: 'product',
    component: () => import('@/features/catalog/ProductPage.vue'),
    props: (route) => ({ id: Number(route.params.id) }),
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/features/auth/LoginPage.vue'),
    meta: { titleKey: 'auth.title', guestOnly: true },
  },
  {
    path: '/cart',
    name: 'cart',
    component: () => import('@/features/cart/CartPage.vue'),
    meta: { titleKey: 'cart.title', requiresAuth: true },
  },
  {
    path: '/orders',
    name: 'orders',
    component: () => import('@/features/orders/OrdersPage.vue'),
    meta: { titleKey: 'orders.title', requiresAuth: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/features/shell/NotFoundPage.vue'),
    meta: { titleKey: 'notFound.title' },
  },
];

/**
 * Only same-site paths are accepted after login ("/cart", not "//evil.example" or
 * "https://..."), so the redirect parameter cannot send users to another site.
 */
export function safeRedirect(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : null;
}

export function createAppRouter(
  history: RouterHistory = createWebHistory(),
): ReturnType<typeof createRouter> {
  const router = createRouter({
    history,
    routes,
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- its replacement (ScrollRestoration) is still experimental in Vue Router 5.
    scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  });

  // Vue Router guards return `true` (continue) or a location (redirect) by design.
  // eslint-disable-next-line sonarjs/function-return-type
  router.beforeEach((to): RouteLocationRaw | true => {
    const auth = useAuthStore();
    if (to.meta.requiresAuth && !auth.isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } };
    }
    if (to.meta.guestOnly && auth.isAuthenticated) {
      return { name: 'catalog' };
    }
    return true;
  });

  return router;
}
