import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';

import { i18n } from '@/i18n';

import { server } from './server';

// jsdom has no matchMedia; the theme reads it when its module loads.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
});

// jsdom has no layout; the router scrolls to the top after each navigation.
Object.defineProperty(window, 'scrollTo', { writable: true, value: vi.fn() });

beforeAll(() => {
  // Every request must be mocked: a test never reaches a real server.
  server.listen({
    onUnhandledFrame: ({ frame, defaults }) => {
      defaults.error();
      const request = (frame.data as { request?: Request } | undefined)?.request;
      throw new Error(
        `Unmocked request in tests: ${request?.method ?? ''} ${request?.url ?? 'unknown'}`,
      );
    },
  });
});

beforeEach(() => {
  i18n.global.locale.value = 'en';
});

afterEach(() => {
  server.resetHandlers();
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.classList.remove('dark');
});

afterAll(() => {
  server.close();
});
