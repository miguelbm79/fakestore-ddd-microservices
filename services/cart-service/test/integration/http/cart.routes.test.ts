import { http, HttpResponse } from 'msw';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createCartModule } from '../../../src/composition-root.js';
import { loadConfig } from '../../../src/infrastructure/config/env.js';
import { runMigrations } from '../../../src/infrastructure/persistence/migrator.js';
import { createApp } from '../../../src/interfaces/http/app.js';
import { PROBLEM_CONTENT_TYPE } from '../../../src/interfaces/http/problem-details.js';
import {
  CATALOG_TEST_URL,
  catalogProduct,
  catalogServer,
  givenCatalogProducts,
  useCatalogServer,
} from '../../helpers/catalog-server.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';
import { PgliteDatabase } from '../../helpers/test-databases.js';

useCatalogServer({ beforeAll, afterEach, afterAll });

const CUSTOMER = '7';
let database: PgliteDatabase;

beforeAll(async () => {
  database = await PgliteDatabase.create();
  await runMigrations(database, createSilentLogger());
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await database.query('TRUNCATE carts CASCADE');
  givenCatalogProducts({
    1: catalogProduct(1, 10_995, 'Backpack'),
    5: catalogProduct(5, 69_500, 'Bracelet'),
  });
});

/** Real wiring (composition root + PostgreSQL schema on PGlite) with the catalog mocked. */
function buildApp(
  environment: NodeJS.ProcessEnv = {},
  checkReadiness = (): Promise<void> => Promise.resolve(),
): ReturnType<typeof createApp> {
  const config = loadConfig({
    DATABASE_URL: 'postgres://unused:unused@localhost:5432/unused',
    CATALOG_SERVICE_URL: CATALOG_TEST_URL,
    CATALOG_MAX_RETRIES: '0',
    ...environment,
  });
  const logger = createSilentLogger();
  return createApp({
    logger,
    serviceName: config.serviceName,
    cart: createCartModule({ config, logger, database }),
    checkReadiness,
  });
}

interface CustomerClient {
  get: (path: string) => request.Test;
  post: (path: string, body?: object) => request.Test;
  patch: (path: string, body: object) => request.Test;
  delete: (path: string) => request.Test;
}

function asCustomer(app: ReturnType<typeof createApp>, customerId = CUSTOMER): CustomerClient {
  return {
    get: (path: string) => request(app).get(path).set('x-customer-id', customerId),
    post: (path: string, body?: object) =>
      request(app).post(path).set('x-customer-id', customerId).send(body),
    patch: (path: string, body: object) =>
      request(app).patch(path).set('x-customer-id', customerId).send(body),
    delete: (path: string) => request(app).delete(path).set('x-customer-id', customerId),
  };
}

describe('customer identity', () => {
  it.each([undefined, 'abc', '0'])('answers 401 when x-customer-id is %s', async (header) => {
    const req = request(buildApp()).get('/cart');
    const response = await (header === undefined ? req : req.set('x-customer-id', header));

    expect(response.status).toBe(401);
    expect(response.headers['content-type']).toContain(PROBLEM_CONTENT_TYPE);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  it('keeps the carts of different customers apart', async () => {
    const app = buildApp();
    await asCustomer(app, '1').post('/cart/items', { productId: 1 });

    const response = await asCustomer(app, '2').get('/cart');

    expect(response.status).toBe(404);
  });
});

describe('cart lifecycle', () => {
  it('runs the full flow: add, change, remove, checkout and history', async () => {
    const customer = asCustomer(buildApp());

    const added = await customer.post('/cart/items', { productId: 1, quantity: 2 });
    await customer.post('/cart/items', { productId: 5 });
    const changed = await customer.patch('/cart/items/1', { quantity: 3 });
    const removed = await customer.delete('/cart/items/5');
    const checkedOut = await customer.post('/cart/checkout');
    const orders = await customer.get('/cart/orders');
    const noActiveCart = await customer.get('/cart');

    expect(added.status).toBe(200);
    expect(added.headers['cache-control']).toBe('no-store');
    expect(added.body.data).toMatchObject({
      status: 'ACTIVE',
      customerId: 7,
      totalQuantity: 2,
      total: { amount: 219.9, amountInCents: 21_990, currency: 'USD' },
    });
    expect(added.body.data.items[0]).toMatchObject({ productId: 1, title: 'Backpack' });
    expect(changed.body.data.totalQuantity).toBe(4);
    expect(removed.body.data.items).toHaveLength(1);
    expect(checkedOut.body.data.status).toBe('CHECKED_OUT');
    expect(checkedOut.body.data.total.amountInCents).toBe(10_995 * 3);
    expect(orders.body.meta).toEqual({ count: 1 });
    expect(orders.body.data[0].id).toBe(checkedOut.body.data.id);
    expect(noActiveCart.status).toBe(404);
  });

  it('clears the cart', async () => {
    const customer = asCustomer(buildApp());
    await customer.post('/cart/items', { productId: 1 });

    const response = await customer.delete('/cart/items');

    expect(response.body.data.items).toEqual([]);
  });

  it('persists the cart between requests', async () => {
    const app = buildApp();
    await asCustomer(app).post('/cart/items', { productId: 5 });

    const response = await asCustomer(app).get('/cart');

    expect(response.status).toBe(200);
    expect(response.body.data.items[0].title).toBe('Bracelet');
  });
});

describe('errors', () => {
  it.each([
    { name: 'a non numeric product id', body: { productId: 'one' } },
    { name: 'a decimal quantity', body: { productId: 1, quantity: 1.5 } },
    { name: 'a missing body', body: undefined },
  ])('answers 400 for $name', async ({ body }) => {
    const response = await asCustomer(buildApp()).post('/cart/items', body);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('answers 422 when a business rule is broken (more than 10 units)', async () => {
    const response = await asCustomer(buildApp()).post('/cart/items', {
      productId: 1,
      quantity: 11,
    });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('DOMAIN_RULE_VIOLATION');
  });

  it('answers 422 when checking out an empty cart', async () => {
    const customer = asCustomer(buildApp());
    await customer.post('/cart/items', { productId: 1 });
    await customer.delete('/cart/items');

    const response = await customer.post('/cart/checkout');

    expect(response.status).toBe(422);
    expect(response.body.detail).toBe('An empty cart cannot be checked out.');
  });

  it('answers 404 for a product the catalog does not know', async () => {
    const response = await asCustomer(buildApp()).post('/cart/items', { productId: 99 });

    expect(response.status).toBe(404);
    expect(response.body.detail).toBe('Product 99 was not found.');
  });

  it('answers 404 when removing a product that is not in the cart', async () => {
    const customer = asCustomer(buildApp());
    await customer.post('/cart/items', { productId: 1 });

    const response = await customer.delete('/cart/items/5');

    expect(response.status).toBe(404);
  });

  it('answers 502, then 503 with Retry-After, when the catalog is down', async () => {
    catalogServer.use(
      http.get(`${CATALOG_TEST_URL}/products/:id`, () => new HttpResponse(null, { status: 500 })),
    );
    const customer = asCustomer(
      buildApp({
        CIRCUIT_BREAKER_FAILURE_THRESHOLD: '1',
        CIRCUIT_BREAKER_RESET_TIMEOUT_MS: '5000',
      }),
    );

    const first = await customer.post('/cart/items', { productId: 1 });
    const second = await customer.post('/cart/items', { productId: 1 });

    expect(first.status).toBe(502);
    expect(second.status).toBe(503);
    expect(second.headers['retry-after']).toBe('5');
  });

  it('answers 404 for unknown routes', async () => {
    const response = await request(buildApp()).get('/nope');

    expect(response.status).toBe(404);
  });
});

describe('cross-service tracing and health', () => {
  it('forwards the x-request-id it received to the catalog service', async () => {
    let forwarded: string | null = null;
    catalogServer.use(
      http.get(`${CATALOG_TEST_URL}/products/:id`, ({ request: catalogRequest }) => {
        forwarded = catalogRequest.headers.get('x-request-id');
        return HttpResponse.json(catalogProduct(1, 100));
      }),
    );

    const response = await asCustomer(buildApp())
      .post('/cart/items', { productId: 1 })
      .set('x-request-id', 'trace-from-gateway-1');

    expect(response.headers['x-request-id']).toBe('trace-from-gateway-1');
    expect(forwarded).toBe('trace-from-gateway-1');
  });

  it('reports ready when the database answers, and not ready when it does not', async () => {
    const ready = await request(buildApp()).get('/health/ready');
    const notReady = await request(
      buildApp({}, () => Promise.reject(new Error('connection refused'))),
    ).get('/health/ready');
    const live = await request(buildApp()).get('/health/live');

    expect(ready.status).toBe(200);
    expect(notReady.status).toBe(503);
    expect(notReady.body).toEqual({ status: 'down', service: 'cart-service' });
    expect(live.body.status).toBe('up');
  });

  it('sets defensive security headers', async () => {
    const response = await request(buildApp()).get('/health/live');

    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
});
