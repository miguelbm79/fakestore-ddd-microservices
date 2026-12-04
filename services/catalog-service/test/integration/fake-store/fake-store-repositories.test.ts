import { delay, http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CategoryName } from '../../../src/domain/category/category-name.js';
import { ProductId } from '../../../src/domain/product/product-id.js';
import { FakeStoreCategoryRepository } from '../../../src/infrastructure/fake-store/fake-store-category-repository.js';
import { FakeStoreClient } from '../../../src/infrastructure/fake-store/fake-store-client.js';
import { isFakeStoreOutage } from '../../../src/infrastructure/fake-store/fake-store-errors.js';
import { FakeStoreProductRepository } from '../../../src/infrastructure/fake-store/fake-store-product-repository.js';
import { CircuitBreaker } from '../../../src/infrastructure/resilience/circuit-breaker.js';
import {
  UpstreamServiceError,
  UpstreamUnavailableError,
} from '../../../src/shared/errors/app-error.js';
import {
  backpackPayload,
  braceletPayload,
  categoriesPayload,
} from '../../fixtures/fake-store-payloads.js';
import {
  FAKE_STORE_TEST_URL,
  fakeStoreServer,
  useFakeStoreServer,
} from '../../helpers/fake-store-server.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

useFakeStoreServer({ beforeAll, afterEach, afterAll });

const url = (path: string): string => `${FAKE_STORE_TEST_URL}${path}`;

function buildRepositories(options: { maxRetries?: number; failureThreshold?: number } = {}): {
  products: FakeStoreProductRepository;
  categories: FakeStoreCategoryRepository;
  logger: ReturnType<typeof createSilentLogger>;
} {
  const logger = createSilentLogger();
  const client = new FakeStoreClient({
    baseUrl: `${FAKE_STORE_TEST_URL}/`,
    timeoutMs: 100,
    maxRetries: options.maxRetries ?? 2,
    retryBaseDelayMs: 1,
    logger,
    circuitBreaker: new CircuitBreaker({
      failureThreshold: options.failureThreshold ?? 10,
      resetTimeoutMs: 10_000,
      isFailure: isFakeStoreOutage,
    }),
  });
  return {
    logger,
    products: new FakeStoreProductRepository(client, logger),
    categories: new FakeStoreCategoryRepository(client, logger),
  };
}

describe('FakeStoreProductRepository', () => {
  it('lists products, forwarding limit and sort to Fake Store', async () => {
    let requestedUrl: URL | undefined;
    fakeStoreServer.use(
      http.get(url('/products'), ({ request }) => {
        requestedUrl = new URL(request.url);
        return HttpResponse.json([braceletPayload, backpackPayload]);
      }),
    );

    const products = await buildRepositories().products.findAll({ limit: 2, sort: 'desc' });

    expect(products.map((product) => product.id.value)).toEqual([5, 1]);
    expect(requestedUrl?.searchParams.get('limit')).toBe('2');
    expect(requestedUrl?.searchParams.get('sort')).toBe('desc');
  });

  it('skips invalid items instead of failing the whole list', async () => {
    fakeStoreServer.use(
      http.get(url('/products'), () => HttpResponse.json([backpackPayload, { id: 'broken' }])),
    );
    const { products, logger } = buildRepositories();
    const warn = vi.spyOn(logger, 'warn');

    const result = await products.findAll({});

    expect(result).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: expect.any(String) }),
      'Skipping invalid product from Fake Store',
    );
  });

  it('fails with UpstreamServiceError when the list is not an array', async () => {
    fakeStoreServer.use(http.get(url('/products'), () => HttpResponse.json({ items: [] })));

    await expect(buildRepositories().products.findAll({})).rejects.toThrow(UpstreamServiceError);
  });

  it('finds a product by id', async () => {
    fakeStoreServer.use(http.get(url('/products/1'), () => HttpResponse.json(backpackPayload)));

    const product = await buildRepositories().products.findById(ProductId.create(1));

    expect(product?.title).toBe(backpackPayload.title);
  });

  it('returns null when Fake Store answers an unknown id with an empty body', async () => {
    fakeStoreServer.use(
      http.get(url('/products/999'), () => new HttpResponse(null, { status: 200 })),
    );

    await expect(buildRepositories().products.findById(ProductId.create(999))).resolves.toBeNull();
  });

  it('fails with UpstreamServiceError when a single product is invalid', async () => {
    fakeStoreServer.use(http.get(url('/products/1'), () => HttpResponse.json({ id: 1 })));

    await expect(buildRepositories().products.findById(ProductId.create(1))).rejects.toThrow(
      UpstreamServiceError,
    );
  });

  it('URL-encodes category names with spaces', async () => {
    let requestedPath: string | undefined;
    fakeStoreServer.use(
      http.get(url('/products/category/:category'), ({ request }) => {
        requestedPath = new URL(request.url).pathname;
        return HttpResponse.json([backpackPayload]);
      }),
    );

    const result = await buildRepositories().products.findByCategory(
      CategoryName.create("men's clothing"),
      {},
    );

    expect(result).toHaveLength(1);
    expect(requestedPath).toBe("/products/category/men's%20clothing");
  });
});

describe('FakeStoreCategoryRepository', () => {
  it('lists categories and skips invalid entries', async () => {
    fakeStoreServer.use(
      http.get(url('/products/categories'), () => HttpResponse.json([...categoriesPayload, 42])),
    );

    const categories = await buildRepositories().categories.findAll();

    expect(categories.map((category) => category.value)).toEqual(categoriesPayload);
  });

  it('fails with UpstreamServiceError when the payload is not an array', async () => {
    fakeStoreServer.use(http.get(url('/products/categories'), () => HttpResponse.json('oops')));

    await expect(buildRepositories().categories.findAll()).rejects.toThrow(UpstreamServiceError);
  });
});

describe('FakeStoreClient resilience', () => {
  it('retries transient 5xx errors and then succeeds', async () => {
    let calls = 0;
    fakeStoreServer.use(
      http.get(url('/products/categories'), () => {
        calls++;
        return calls === 1
          ? new HttpResponse(null, { status: 503 })
          : HttpResponse.json(categoriesPayload);
      }),
    );

    const categories = await buildRepositories().categories.findAll();

    expect(categories).toHaveLength(4);
    expect(calls).toBe(2);
  });

  it('does not retry client errors such as 404', async () => {
    let calls = 0;
    fakeStoreServer.use(
      http.get(url('/products/categories'), () => {
        calls++;
        return new HttpResponse(null, { status: 404 });
      }),
    );

    await expect(buildRepositories().categories.findAll()).rejects.toThrow(UpstreamServiceError);
    expect(calls).toBe(1);
  });

  it('does not retry bodies that are not valid JSON', async () => {
    let calls = 0;
    fakeStoreServer.use(
      http.get(url('/products/categories'), () => {
        calls++;
        return new HttpResponse('<html>maintenance</html>', { status: 200 });
      }),
    );

    await expect(buildRepositories().categories.findAll()).rejects.toThrow(UpstreamServiceError);
    expect(calls).toBe(1);
  });

  it('times out slow responses and retries them', async () => {
    let calls = 0;
    fakeStoreServer.use(
      http.get(url('/products/categories'), async () => {
        calls++;
        await delay(1_000);
        return HttpResponse.json(categoriesPayload);
      }),
    );

    await expect(buildRepositories().categories.findAll()).rejects.toThrow(UpstreamServiceError);
    expect(calls).toBe(3);
  });

  it('opens the circuit after repeated failures and then fails fast with 503', async () => {
    let calls = 0;
    fakeStoreServer.use(
      http.get(url('/products/categories'), () => {
        calls++;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    const { categories } = buildRepositories({ maxRetries: 0, failureThreshold: 3 });

    for (let i = 0; i < 3; i++) {
      await expect(categories.findAll()).rejects.toThrow(UpstreamServiceError);
    }
    const error: unknown = await categories.findAll().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UpstreamUnavailableError);
    expect((error as UpstreamUnavailableError).retryAfterSeconds).toBe(10);
    expect(calls).toBe(3);
  });
});
