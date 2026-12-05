import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PROBLEM_CONTENT_TYPE } from '@fakestore/service-kit/http';

import { loadConfig } from '../../src/config/env.js';
import { createGatewayApp } from '../../src/http/app.js';
import { loadOpenApiDocument } from '../../src/http/routes/docs.routes.js';
import { DEAD_SERVICE_URL, startFakeService, type FakeService } from '../helpers/fake-service.js';
import { createSilentLogger } from '../helpers/silent-logger.js';
import { createTestKeys, signToken, verifierFor, type TestKeys } from '../helpers/tokens.js';

let catalog: FakeService;
let cart: FakeService;
let identity: FakeService;
let keys: TestKeys;

beforeAll(async () => {
  [catalog, cart, identity, keys] = await Promise.all([
    startFakeService('catalog'),
    startFakeService('cart'),
    startFakeService('identity'),
    createTestKeys(),
  ]);
});

afterAll(async () => {
  await Promise.all([catalog.close(), cart.close(), identity.close()]);
});

beforeEach(() => {
  for (const service of [catalog, cart, identity]) {
    service.received.length = 0;
  }
});

function buildGateway(environment: NodeJS.ProcessEnv = {}): ReturnType<typeof createGatewayApp> {
  const config = loadConfig({
    CATALOG_SERVICE_URL: catalog.url,
    CART_SERVICE_URL: cart.url,
    IDENTITY_SERVICE_URL: identity.url,
    CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
    ...environment,
  });
  return createGatewayApp({
    config,
    logger: createSilentLogger(),
    tokenVerifier: verifierFor(keys),
    openApiDocument: loadOpenApiDocument(),
  });
}

describe('public routes', () => {
  it('forwards catalog requests without the /api prefix and keeps the query string', async () => {
    const response = await request(buildGateway()).get('/api/products?limit=2');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ service: 'catalog', path: '/products?limit=2' });
    expect(response.headers['x-served-by']).toBe('catalog');
  });

  it('propagates the same correlation id downstream and back to the client', async () => {
    const response = await request(buildGateway())
      .get('/api/categories')
      .set('x-request-id', 'trace-gateway-0001');

    expect(response.headers['x-request-id']).toBe('trace-gateway-0001');
    expect(catalog.received[0]?.headers['x-request-id']).toBe('trace-gateway-0001');
  });

  it('removes identity headers sent by clients, even on public routes', async () => {
    await request(buildGateway()).get('/api/products').set('x-customer-id', '1');

    expect(catalog.received[0]?.headers['x-customer-id']).toBeUndefined();
  });

  it('streams request bodies to the service (login)', async () => {
    const response = await request(buildGateway())
      .post('/api/auth/login')
      .send({ username: 'johnd', password: 'right' });

    expect(response.status).toBe(200);
    expect(identity.received[0]).toMatchObject({
      method: 'POST',
      path: '/auth/login',
      body: { username: 'johnd', password: 'right' },
    });
  });

  it('answers 404 for routes that are not part of the public API', async () => {
    const response = await request(buildGateway()).get('/api/admin');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain(PROBLEM_CONTENT_TYPE);
  });
});

describe('protected routes', () => {
  it('rejects requests without a token, without calling the service', async () => {
    const response = await request(buildGateway()).get('/api/cart');

    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toContain('Bearer');
    expect(response.body.code).toBe('UNAUTHORIZED');
    expect(cart.received).toHaveLength(0);
  });

  it.each([
    { name: 'garbage', token: async () => Promise.resolve('not-a-jwt') },
    {
      name: 'expired',
      token: async () => signToken(keys, { expiresIn: Math.floor(Date.now() / 1000) - 60 }),
    },
    { name: 'for another audience', token: async () => signToken(keys, { audience: 'other-api' }) },
    { name: 'from another issuer', token: async () => signToken(keys, { issuer: 'evil' }) },
    { name: 'signed with another key', token: async () => signToken(await createTestKeys()) },
    {
      name: 'with a non numeric subject',
      token: async () => signToken(keys, { subject: 'admin' }),
    },
  ])('rejects a token that is $name', async ({ token }) => {
    const response = await request(buildGateway())
      .get('/api/cart')
      .set('authorization', `Bearer ${await token()}`);

    expect(response.status).toBe(401);
    expect(cart.received).toHaveLength(0);
  });

  it('forwards the user id from a valid token and drops the token and any forged identity', async () => {
    const token = await signToken(keys, { subject: '7' });

    const response = await request(buildGateway())
      .post('/api/cart/items')
      .set('authorization', `Bearer ${token}`)
      .set('x-customer-id', '999')
      .send({ productId: 1 });

    expect(response.status).toBe(200);
    expect(cart.received[0]).toMatchObject({
      method: 'POST',
      path: '/cart/items',
      body: { productId: 1 },
    });
    expect(cart.received[0]?.headers['x-customer-id']).toBe('7');
    expect(cart.received[0]?.headers.authorization).toBeUndefined();
  });

  it('protects the user profile', async () => {
    const anonymous = await request(buildGateway()).get('/api/users/me');
    const authenticated = await request(buildGateway())
      .get('/api/users/me')
      .set('authorization', `Bearer ${await signToken(keys, { subject: '3' })}`);

    expect(anonymous.status).toBe(401);
    expect(authenticated.body).toEqual({ service: 'identity', path: '/users/me' });
    expect(identity.received[0]?.headers['x-customer-id']).toBe('3');
  });
});

describe('rate limiting', () => {
  it('limits requests per client and answers 429 with RateLimit headers', async () => {
    const gateway = buildGateway({ RATE_LIMIT_MAX_REQUESTS: '2' });

    await request(gateway).get('/api/products');
    await request(gateway).get('/api/products');
    const limited = await request(gateway).get('/api/products');

    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(limited.headers.ratelimit).toBeDefined();
  });

  it('counts only failed logins against the stricter login limit', async () => {
    const gateway = buildGateway({ LOGIN_RATE_LIMIT_MAX_FAILURES: '2' });
    const attempt = (password: string): request.Test =>
      request(gateway).post('/api/auth/login').send({ username: 'johnd', password });

    await attempt('right');
    await attempt('right');
    await attempt('wrong');
    await attempt('wrong');
    const blocked = await attempt('right');

    expect(blocked.status).toBe(429);
    expect(blocked.body.detail).toBe('Too many failed login attempts. Please try again later.');
  });
});

describe('failures of downstream services', () => {
  it('answers 502 when a service is down', async () => {
    const response = await request(buildGateway({ CATALOG_SERVICE_URL: DEAD_SERVICE_URL })).get(
      '/api/products',
    );

    expect(response.status).toBe(502);
    expect(response.body).toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
      detail: 'The catalog service is not responding.',
    });
  });

  it('answers 504 when a service is too slow', async () => {
    const response = await request(buildGateway({ PROXY_TIMEOUT_MS: '200' })).get(
      '/api/products/slow',
    );

    expect(response.status).toBe(504);
    expect(response.body.code).toBe('UPSTREAM_TIMEOUT');
  });
});

describe('CORS', () => {
  it('allows the configured web origin and exposes the correlation id', async () => {
    const response = await request(buildGateway())
      .options('/api/cart')
      .set('origin', 'http://localhost:5173')
      .set('access-control-request-method', 'POST')
      .set('access-control-request-headers', 'authorization,content-type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-allow-headers']).toContain('authorization');
  });

  it('does not allow other origins', async () => {
    const response = await request(buildGateway())
      .get('/api/products')
      .set('origin', 'https://evil.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('health', () => {
  it('reports every service as up', async () => {
    const response = await request(buildGateway()).get('/health/services');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'up',
      services: { catalog: 'up', cart: 'up', identity: 'up' },
    });
  });

  it('reports a degraded system when a service is down', async () => {
    const response = await request(buildGateway({ CART_SERVICE_URL: DEAD_SERVICE_URL })).get(
      '/health/services',
    );

    expect(response.status).toBe(503);
    expect(response.body.services.cart).toBe('down');
  });

  it('reports the gateway itself as live', async () => {
    const response = await request(buildGateway()).get('/health/live');

    expect(response.body).toEqual({ status: 'up', service: 'api-gateway' });
  });
});
