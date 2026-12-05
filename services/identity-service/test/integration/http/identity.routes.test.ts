import { createLocalJWKSet, jwtVerify, type JWK } from 'jose';
import { http, HttpResponse } from 'msw';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createIdentityModule } from '../../../src/composition-root.js';
import { loadConfig } from '../../../src/infrastructure/config/env.js';
import {
  loadSigningKey,
  type SigningKey,
} from '../../../src/infrastructure/security/signing-key.js';
import { createApp } from '../../../src/interfaces/http/app.js';
import { johnPayload, morPayload, VALID_PASSWORDS } from '../../fixtures/fake-store-users.js';
import {
  FAKE_STORE_TEST_URL,
  fakeStoreServer,
  useFakeStoreServer,
} from '../../helpers/fake-store-server.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

useFakeStoreServer({ beforeAll, afterEach, afterAll });

const url = (path: string): string => `${FAKE_STORE_TEST_URL}${path}`;
let signingKey: SigningKey;

beforeAll(async () => {
  signingKey = await loadSigningKey(null, createSilentLogger());
});

/** Fake Store as documented: 201 + token, or 401 with a plain-text message. */
function givenFakeStoreUsers(): void {
  fakeStoreServer.use(
    http.post(url('/auth/login'), async ({ request: loginRequest }) => {
      const { username, password } = (await loginRequest.json()) as Record<string, string>;
      return username && VALID_PASSWORDS[username] === password
        ? HttpResponse.json({ token: 'fake-store-token' }, { status: 201 })
        : new HttpResponse('username or password is incorrect', { status: 401 });
    }),
    http.get(url('/users'), () => HttpResponse.json([johnPayload, morPayload])),
    http.get(url('/users/:id'), ({ params }) => {
      const user = [johnPayload, morPayload].find(
        (candidate) => candidate.id === Number(params.id),
      );
      return user ? HttpResponse.json(user) : new HttpResponse(null, { status: 200 });
    }),
  );
}

beforeEach(givenFakeStoreUsers);

function buildApp(environment: NodeJS.ProcessEnv = {}): ReturnType<typeof createApp> {
  const config = loadConfig({
    FAKE_STORE_BASE_URL: FAKE_STORE_TEST_URL,
    FAKE_STORE_MAX_RETRIES: '1',
    FAKE_STORE_RETRY_BASE_DELAY_MS: '1',
    ...environment,
  });
  const logger = createSilentLogger();
  return createApp({
    logger,
    serviceName: config.serviceName,
    identity: createIdentityModule({ config, logger, signingKey }),
  });
}

function login(username: string, password: string): request.Test {
  return request(buildApp()).post('/auth/login').send({ username, password });
}

describe('POST /auth/login', () => {
  it('returns our own signed access token and the public profile', async () => {
    const response = await login('mor_2314', '83r5^_');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: 2, username: 'mor_2314', displayName: 'David Morrison' },
    });
    expect(response.body.data.accessToken).not.toBe('fake-store-token');

    const { payload } = await jwtVerify(
      response.body.data.accessToken as string,
      createLocalJWKSet({ keys: [signingKey.publicJwk] }),
      { issuer: 'fakestore-identity', audience: 'fakestore-api' },
    );
    expect(payload.sub).toBe('2');
  });

  it('never exposes the passwords that Fake Store returns', async () => {
    const response = await login('johnd', 'm38rmF$');

    expect(JSON.stringify(response.body)).not.toContain('m38rmF$');
    expect(JSON.stringify(response.body)).not.toContain('password');
  });

  it.each([
    { name: 'a wrong password', username: 'johnd', password: 'wrong' },
    { name: 'an unknown user', username: 'ghost', password: 'whatever' },
  ])('answers 401 for $name', async ({ username, password }) => {
    const response = await login(username, password);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      code: 'UNAUTHORIZED',
      detail: 'Invalid username or password.',
    });
  });

  it('answers 400 for a malformed body', async () => {
    const response = await request(buildApp()).post('/auth/login').send({ username: 'johnd' });

    expect(response.status).toBe(400);
    expect(response.body.errors[0].field).toBe('password');
  });

  it('retries a transient Fake Store failure', async () => {
    let calls = 0;
    fakeStoreServer.use(
      http.post(url('/auth/login'), () => {
        calls++;
        return calls === 1
          ? new HttpResponse(null, { status: 503 })
          : HttpResponse.json({ token: 't' }, { status: 201 });
      }),
    );

    const response = await login('johnd', 'm38rmF$');

    expect(response.status).toBe(200);
    expect(calls).toBe(2);
  });

  it('answers 502 when Fake Store keeps failing', async () => {
    fakeStoreServer.use(
      http.post(url('/auth/login'), () => new HttpResponse(null, { status: 500 })),
    );

    const response = await login('johnd', 'm38rmF$');

    expect(response.status).toBe(502);
  });

  it('answers 503 once the circuit breaker opens', async () => {
    fakeStoreServer.use(
      http.post(url('/auth/login'), () => new HttpResponse(null, { status: 500 })),
    );
    const app = buildApp({ FAKE_STORE_MAX_RETRIES: '0', CIRCUIT_BREAKER_FAILURE_THRESHOLD: '1' });

    await request(app).post('/auth/login').send({ username: 'johnd', password: 'x' });
    const response = await request(app)
      .post('/auth/login')
      .send({ username: 'johnd', password: 'x' });

    expect(response.status).toBe(503);
    expect(response.headers['retry-after']).toBe('30');
  });
});

describe('GET /users/me', () => {
  it('returns the profile of the user identified by the gateway', async () => {
    const response = await request(buildApp()).get('/users/me').set('x-customer-id', '1');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: 1,
      username: 'johnd',
      email: 'john@gmail.com',
      firstName: 'john',
      lastName: 'doe',
      displayName: 'John Doe',
    });
  });

  it('answers 401 without identity and 404 for an unknown user', async () => {
    const anonymous = await request(buildApp()).get('/users/me');
    const unknown = await request(buildApp()).get('/users/me').set('x-customer-id', '99');

    expect(anonymous.status).toBe(401);
    expect(unknown.status).toBe(404);
  });

  it('answers 502 when Fake Store returns an unexpected user payload', async () => {
    fakeStoreServer.use(http.get(url('/users/:id'), () => HttpResponse.json({ id: 1 })));

    const response = await request(buildApp()).get('/users/me').set('x-customer-id', '1');

    expect(response.status).toBe(502);
  });
});

describe('GET /.well-known/jwks.json', () => {
  it('publishes only the public key', async () => {
    const response = await request(buildApp()).get('/.well-known/jwks.json');
    const keys = response.body.keys as JWK[];

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=300');
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatchObject({
      kty: 'RSA',
      alg: 'RS256',
      use: 'sig',
      kid: signingKey.publicJwk.kid,
    });
    expect(keys[0]).not.toHaveProperty('d');
  });
});

describe('health', () => {
  it('reports the service as up', async () => {
    const response = await request(buildApp()).get('/health/ready');

    expect(response.body).toEqual({ status: 'up', service: 'identity-service' });
  });
});
