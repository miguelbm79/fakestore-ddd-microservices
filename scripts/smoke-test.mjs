// End-to-end smoke test against a running stack (npm run stack:up), through the gateway only.
// Usage: npm run test:smoke                      (http://localhost:3000)
//        SMOKE_BASE_URL=https://example.org npm run test:smoke
import { strict as assert } from 'node:assert';

const BASE_URL = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const DEMO_USER = { username: 'mor_2314', password: '83r5^_' };

async function call(method, path, { token, body } = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'x-request-id': `smoke-${Date.now()}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const checks = [];
let token;

checks.push([
  'every service is up',
  async () => {
    const { status, body } = await call('GET', '/health/services');
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.status, 'up');
  },
]);

checks.push([
  'lists products (catalog via Fake Store)',
  async () => {
    const { status, body } = await call('GET', '/api/products?limit=2');
    assert.equal(status, 200);
    assert.equal(body.meta.count, 2);
    assert.ok(Number.isInteger(body.data[0].price.amountInCents));
  },
]);

checks.push([
  'logs in and receives an RS256 access token',
  async () => {
    const { status, body } = await call('POST', '/api/auth/login', { body: DEMO_USER });
    assert.equal(status, 200, JSON.stringify(body));
    token = body.data.accessToken;
    const header = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString());
    assert.equal(header.alg, 'RS256');
  },
]);

checks.push([
  'reads the profile without exposing the password',
  async () => {
    const { status, body } = await call('GET', '/api/users/me', { token });
    assert.equal(status, 200);
    assert.equal(body.data.username, DEMO_USER.username);
    assert.ok(!JSON.stringify(body).includes(DEMO_USER.password));
  },
]);

checks.push([
  'adds a product to the cart (cart -> catalog -> PostgreSQL)',
  async () => {
    const { status, body } = await call('POST', '/api/cart/items', {
      token,
      body: { productId: 1, quantity: 2 },
    });
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(body.data.items.some((item) => item.productId === 1));
  },
]);

checks.push([
  'checks out and finds the order in the history',
  async () => {
    const checkout = await call('POST', '/api/cart/checkout', { token });
    assert.equal(checkout.status, 200, JSON.stringify(checkout.body));
    assert.equal(checkout.body.data.status, 'CHECKED_OUT');
    const orders = await call('GET', '/api/cart/orders', { token });
    assert.ok(orders.body.data.some((order) => order.id === checkout.body.data.id));
  },
]);

checks.push([
  'rejects the cart without a token (401 Problem Details)',
  async () => {
    const { status, body } = await call('GET', '/api/cart');
    assert.equal(status, 401);
    assert.equal(body.code, 'UNAUTHORIZED');
  },
]);

checks.push([
  'serves the OpenAPI contract',
  async () => {
    const { status, body } = await call('GET', '/openapi.json');
    assert.equal(status, 200);
    assert.equal(body.openapi, '3.1.0');
  },
]);

let failures = 0;
for (const [name, check] of checks) {
  try {
    await check();
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failures++;
    process.stdout.write(`  ✗ ${name}\n    ${error.message}\n`);
    if (!token && name.startsWith('logs in')) break; // later checks need the token
  }
}
process.stdout.write(
  `\n${checks.length - failures}/${checks.length} smoke checks passed against ${BASE_URL}\n`,
);
process.exitCode = failures === 0 ? 0 : 1;
