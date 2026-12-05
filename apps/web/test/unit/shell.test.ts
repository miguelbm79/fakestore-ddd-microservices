import { describe, expect, it } from 'vitest';
import { createMemoryHistory } from 'vue-router';

import { useTheme } from '@/composables/use-theme';
import { categoryKey, currentLocale, detectLocale, i18n, setLocale } from '@/i18n';
import { createAppRouter, safeRedirect } from '@/router';

import { setupStores, signIn } from '../helpers/render';

describe('i18n', () => {
  it('prefers the saved language, then the browser language', () => {
    expect(detectLocale()).toBe('en');
    localStorage.setItem('fakestore.locale', 'es');
    expect(detectLocale()).toBe('es');
  });

  it('switches language, updates <html lang> and remembers the choice', () => {
    setLocale('es');

    expect(currentLocale()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    expect(localStorage.getItem('fakestore.locale')).toBe('es');
    expect(i18n.global.t('nav.shop')).toBe('Tienda');
  });

  it('builds translation keys from category names', () => {
    expect(categoryKey("Men's Clothing")).toBe('categories.men-s-clothing');
  });
});

describe('theme', () => {
  it('toggles dark mode and remembers the choice', () => {
    const { isDark, toggle } = useTheme();

    toggle();

    expect(isDark.value).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('fakestore.theme')).toBe('dark');
    toggle();
    expect(isDark.value).toBe(false);
  });
});

describe('router', () => {
  it.each([
    ['/cart', '/cart'],
    ['/products/1?x=1', '/products/1?x=1'],
    ['//evil.example', null],
    ['https://evil.example', null],
    [undefined, null],
  ])('only allows same-site redirects: %j -> %j', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected);
  });

  it('sends signed-out users to the login page and back', async () => {
    setupStores();
    const router = createAppRouter(createMemoryHistory());

    await router.push('/orders');

    expect(router.currentRoute.value.name).toBe('login');
    expect(router.currentRoute.value.query.redirect).toBe('/orders');
  });

  it('keeps signed-in users away from the login page', async () => {
    signIn();
    setupStores();
    const router = createAppRouter(createMemoryHistory());

    await router.push('/login');

    expect(router.currentRoute.value.name).toBe('catalog');
  });
});
