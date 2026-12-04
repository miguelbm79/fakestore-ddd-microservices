import { http, HttpResponse } from 'msw';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createCatalogUseCases } from '../../../src/composition-root.js';
import { loadConfig } from '../../../src/infrastructure/config/env.js';
import { createApp } from '../../../src/interfaces/http/app.js';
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

/** Real wiring (composition root) with Fake Store simulated by msw. Cache disabled. */
function buildApp(environment: NodeJS.ProcessEnv = {}): ReturnType<typeof createApp> {
  const config = loadConfig({
    FAKE_STORE_BASE_URL: FAKE_STORE_TEST_URL,
    FAKE_STORE_MAX_RETRIES: '0',
    CATALOG_CACHE_TTL_SECONDS: '0',
    ...environment,
  });
  const logger = createSilentLogger();
  return createApp({
    logger,
    serviceName: config.serviceName,
    catalog: createCatalogUseCases({ config, logger }),
  });
}

function givenCategories(): void {
  fakeStoreServer.use(
    http.get(url('/products/categories'), () => HttpResponse.json(categoriesPayload)),
  );
}

describe('GET /products', () => {
  it('returns the product list with metadata and cache headers', async () => {
    fakeStoreServer.use(
      http.get(url('/products'), () => HttpResponse.json([backpackPayload, braceletPayload])),
    );

    const response = await request(buildApp()).get('/products?limit=2&sort=asc');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    expect(response.body.meta).toEqual({ count: 2 });
    expect(response.body.data[0]).toEqual({
      id: 1,
      title: backpackPayload.title,
      description: backpackPayload.description,
      price: { amount: 109.95, amountInCents: 10995, currency: 'USD' },
      category: "men's clothing",
      image: backpackPayload.image,
      rating: { rate: 3.9, count: 120 },
    });
  });

  it.each([
    { query: 'limit=abc', field: 'limit' },
    { query: 'limit=0', field: 'limit' },
    { query: 'limit=101', field: 'limit' },
    { query: 'sort=random', field: 'sort' },
  ])('rejects invalid query "$query" with 400', async ({ query, field }) => {
    const response = await request(buildApp()).get(`/products?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors[0].field).toBe(field);
  });

  it('answers 502 when Fake Store fails', async () => {
    fakeStoreServer.use(http.get(url('/products'), () => new HttpResponse(null, { status: 500 })));

    const response = await request(buildApp()).get('/products');

    expect(response.status).toBe(502);
    expect(response.body.code).toBe('UPSTREAM_ERROR');
  });

  it('answers 503 with Retry-After once the circuit breaker opens', async () => {
    fakeStoreServer.use(http.get(url('/products'), () => new HttpResponse(null, { status: 500 })));
    const app = buildApp({
      CIRCUIT_BREAKER_FAILURE_THRESHOLD: '1',
      CIRCUIT_BREAKER_RESET_TIMEOUT_MS: '15000',
    });

    await request(app).get('/products');
    const response = await request(app).get('/products');

    expect(response.status).toBe(503);
    expect(response.headers['retry-after']).toBe('15');
    expect(response.body.code).toBe('UPSTREAM_UNAVAILABLE');
  });
});

describe('GET /products/:id', () => {
  it('returns one product', async () => {
    fakeStoreServer.use(http.get(url('/products/5'), () => HttpResponse.json(braceletPayload)));

    const response = await request(buildApp()).get('/products/5');

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(5);
    expect(response.body.data.price.amount).toBe(695);
  });

  it('answers 404 when Fake Store returns an empty body', async () => {
    fakeStoreServer.use(http.get(url('/products/999'), () => new HttpResponse(null)));

    const response = await request(buildApp()).get('/products/999');

    expect(response.status).toBe(404);
    expect(response.body.detail).toBe('Product 999 was not found.');
  });

  it.each(['0', '-3', 'abc', '1.5'])('rejects the id "%s" with 400', async (id) => {
    const response = await request(buildApp()).get(`/products/${id}`);

    expect(response.status).toBe(400);
  });
});

describe('GET /categories', () => {
  it('returns all categories', async () => {
    givenCategories();

    const response = await request(buildApp()).get('/categories');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: categoriesPayload, meta: { count: 4 } });
  });
});

describe('GET /categories/:category/products', () => {
  it('returns the products of a category whose name has spaces', async () => {
    givenCategories();
    fakeStoreServer.use(
      http.get(url('/products/category/:category'), () => HttpResponse.json([backpackPayload])),
    );

    const response = await request(buildApp()).get("/categories/men's%20clothing/products");

    expect(response.status).toBe(200);
    const body = response.body as { data: { id: number }[] };
    expect(body.data.map((product) => product.id)).toEqual([1]);
  });

  it('answers 404 for an unknown category', async () => {
    givenCategories();

    const response = await request(buildApp()).get('/categories/toys/products');

    expect(response.status).toBe(404);
    expect(response.body.detail).toBe('Category "toys" does not exist.');
  });

  it('validates the query string', async () => {
    const response = await request(buildApp()).get('/categories/jewelery/products?limit=-1');

    expect(response.status).toBe(400);
  });
});
