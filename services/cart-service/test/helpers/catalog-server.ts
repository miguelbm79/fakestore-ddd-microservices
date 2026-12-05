import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';

/** Base URL of the catalog service in tests; msw answers instead of a real server. */
export const CATALOG_TEST_URL = 'https://catalog.test';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export const catalogServer = setupServer();

function requestUrlOf(frameData: unknown): URL | undefined {
  const request = (frameData as { request?: Request } | undefined)?.request;
  return request ? new URL(request.url) : undefined;
}

/** A catalog response in the exact shape the catalog service returns. */
export function catalogProduct(
  id: number,
  amountInCents: number,
  title = `Product ${String(id)}`,
): JsonBodyType {
  return {
    data: {
      id,
      title,
      description: 'A product.',
      price: { amount: amountInCents / 100, amountInCents, currency: 'USD' },
      category: 'electronics',
      image: `https://fakestoreapi.com/img/${String(id)}.png`,
      rating: { rate: 4, count: 10 },
    },
  };
}

/** Serves the given products from GET /products/:id; unknown ids answer 404. */
export function givenCatalogProducts(products: Record<number, JsonBodyType>): void {
  catalogServer.use(
    http.get(`${CATALOG_TEST_URL}/products/:id`, ({ params }) => {
      const product = products[Number(params.id)];
      return product
        ? HttpResponse.json(product)
        : HttpResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
    }),
  );
}

/** Localhost (supertest calling the app) passes through; anything unmocked fails the test. */
export function useCatalogServer(hooks: {
  beforeAll: (fn: () => void) => void;
  afterEach: (fn: () => void) => void;
  afterAll: (fn: () => void) => void;
}): void {
  hooks.beforeAll(() => {
    catalogServer.listen({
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
    catalogServer.resetHandlers();
  });
  hooks.afterAll(() => {
    catalogServer.close();
  });
}
