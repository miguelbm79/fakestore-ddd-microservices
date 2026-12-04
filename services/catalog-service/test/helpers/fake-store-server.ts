import { setupServer } from 'msw/node';

/** Base URL used in tests; msw intercepts every request to it, nothing leaves the machine. */
export const FAKE_STORE_TEST_URL = 'https://fakestore.test';

export const fakeStoreServer = setupServer();

/** Registers msw lifecycle hooks; unexpected requests fail the test. */
export function useFakeStoreServer(hooks: {
  beforeAll: (fn: () => void) => void;
  afterEach: (fn: () => void) => void;
  afterAll: (fn: () => void) => void;
}): void {
  hooks.beforeAll(() => {
    fakeStoreServer.listen({ onUnhandledFrame: 'error' });
  });
  hooks.afterEach(() => {
    fakeStoreServer.resetHandlers();
  });
  hooks.afterAll(() => {
    fakeStoreServer.close();
  });
}
