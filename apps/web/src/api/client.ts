import createClient, { type Client, type Middleware } from 'openapi-fetch';

import type { paths } from './schema';

export type ApiClient = Client<paths>;

export interface ApiClientOptions {
  /** Defaults to the page's own origin: the web server proxies /api to the gateway. */
  readonly baseUrl?: string;
  /** Current access token, or null when signed out. */
  readonly getToken: () => string | null;
  /** Called when the gateway rejects our token (expired or revoked). */
  readonly onUnauthorized: () => void;
}

/**
 * Typed HTTP client generated from the gateway's OpenAPI contract: paths, parameters,
 * bodies and responses are all checked by TypeScript, so a contract change breaks the build.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const client = createClient<paths>({
    baseUrl: options.baseUrl ?? window.location.origin,
    // Look fetch up on every call, so tools that replace it (e.g. msw in tests) are honored.
    fetch: (request) => globalThis.fetch(request),
  });

  const authentication: Middleware = {
    onRequest({ request }) {
      const token = options.getToken();
      if (token) {
        request.headers.set('authorization', `Bearer ${token}`);
      }
      return request;
    },
    onResponse({ request, response }) {
      if (response.status === 401 && request.headers.has('authorization')) {
        options.onUnauthorized();
      }
      return response;
    },
  };
  client.use(authentication);

  return client;
}

let current: ApiClient | null = null;

/** Called once at startup (main.ts) and by tests. */
export function configureApi(options: ApiClientOptions): ApiClient {
  current = createApiClient(options);
  return current;
}

export function useApi(): ApiClient {
  if (!current) {
    throw new Error('The API client is not configured. Call configureApi() first.');
  }
  return current;
}
