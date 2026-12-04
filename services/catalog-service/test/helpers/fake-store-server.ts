import { setupServer } from 'msw/node';

/** Base URL used in tests; msw intercepts every request to it, nothing leaves the machine. */
export const FAKE_STORE_TEST_URL = 'https://fakestore.test';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export const fakeStoreServer = setupServer();

function requestUrlOf(frameData: unknown): URL | undefined {
  const request = (frameData as { request?: Request } | undefined)?.request;
  return request ? new URL(request.url) : undefined;
}

/**
 * Registers msw lifecycle hooks. Requests to localhost (supertest calling the app under test)
 * pass through; any other unmocked request fails the test, so tests never hit the internet.
 */
export function useFakeStoreServer(hooks: {
  beforeAll: (fn: () => void) => void;
  afterEach: (fn: () => void) => void;
  afterAll: (fn: () => void) => void;
}): void {
  hooks.beforeAll(() => {
    fakeStoreServer.listen({
      onUnhandledFrame: ({ frame, defaults }) => {
        const requestUrl = requestUrlOf(frame.data);
        if (requestUrl && LOCAL_HOSTS.has(requestUrl.hostname)) {
          return;
        }
        defaults.error();
        throw new Error(`Unmocked request in tests: ${requestUrl?.href ?? 'unknown'}`);
      },
    });
  });
  hooks.afterEach(() => {
    fakeStoreServer.resetHandlers();
  });
  hooks.afterAll(() => {
    fakeStoreServer.close();
  });
}
