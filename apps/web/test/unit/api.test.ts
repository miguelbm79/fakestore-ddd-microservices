import { describe, expect, it, vi } from 'vitest';

import { createApiClient, useApi } from '@/api/client';
import { ApiError, call } from '@/api/errors';

import { problem, PRODUCTS } from '../helpers/fixtures';
import { apiUrl, http, HttpResponse, PROBLEM_HEADERS, server } from '../helpers/server';

describe('ApiError', () => {
  it('reads code, detail, request id and Retry-After from a Problem Details response', () => {
    const response = new Response(null, { status: 429, headers: { 'retry-after': '90' } });

    const error = ApiError.fromResponse(response, problem(429, 'TOO_MANY_REQUESTS', 'Slow down.'));

    expect(error).toMatchObject({
      message: 'Slow down.',
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      retryAfterSeconds: 90,
      requestId: 'req-12345678',
    });
  });

  it('falls back to the HTTP status when the body is not a problem document', () => {
    const error = ApiError.fromResponse(
      new Response(null, { status: 502, statusText: 'Bad Gateway' }),
      '<html>',
    );

    expect(error).toMatchObject({
      status: 502,
      code: 'HTTP_502',
      retryAfterSeconds: null,
      requestId: null,
    });
    expect(error.message).toBe('Bad Gateway');
  });

  it('describes network failures with status 0', () => {
    const cause = new TypeError('fetch failed');

    expect(ApiError.network(cause)).toMatchObject({ status: 0, code: 'NETWORK_ERROR', cause });
  });
});

describe('typed client', () => {
  const client = createApiClient({ getToken: () => 'token-123', onUnauthorized: vi.fn() });

  it('returns typed data and sends the bearer token', async () => {
    let authorization: string | null = null;
    server.use(
      http.get(apiUrl('/api/products'), ({ request }) => {
        authorization = request.headers.get('authorization');
        return HttpResponse.json({ data: PRODUCTS, meta: { count: PRODUCTS.length } });
      }),
    );

    const { data } = await call(client.GET('/api/products'));

    expect(data.map((p) => p.id)).toEqual([1, 5, 9]);
    expect(authorization).toBe('Bearer token-123');
  });

  it('throws an ApiError for error responses', async () => {
    server.use(
      http.get(apiUrl('/api/products/{id}'.replace('{id}', '999')), () =>
        HttpResponse.json(problem(404, 'NOT_FOUND'), { status: 404, headers: PROBLEM_HEADERS }),
      ),
    );

    const failure = call(client.GET('/api/products/{id}', { params: { path: { id: 999 } } }));

    await expect(failure).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      isNotFound: true,
    });
  });

  it('reports a rejected token so the session can end', async () => {
    const onUnauthorized = vi.fn();
    const signedIn = createApiClient({ getToken: () => 'expired', onUnauthorized });
    server.use(
      http.get(apiUrl('/api/cart'), () =>
        HttpResponse.json(problem(401, 'UNAUTHORIZED'), { status: 401, headers: PROBLEM_HEADERS }),
      ),
    );

    await expect(call(signedIn.GET('/api/cart'))).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('does not end a session for a 401 to an anonymous request (wrong password)', async () => {
    const onUnauthorized = vi.fn();
    const anonymous = createApiClient({ getToken: () => null, onUnauthorized });
    server.use(
      http.post(apiUrl('/api/auth/login'), () =>
        HttpResponse.json(problem(401, 'UNAUTHORIZED'), { status: 401, headers: PROBLEM_HEADERS }),
      ),
    );

    await expect(
      call(anonymous.POST('/api/auth/login', { body: { username: 'x', password: 'y' } })),
    ).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('turns network failures into ApiError', async () => {
    server.use(http.get(apiUrl('/api/categories'), () => HttpResponse.error()));

    await expect(call(client.GET('/api/categories'))).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });
});

describe('useApi', () => {
  it('fails clearly when used before configureApi', async () => {
    vi.resetModules();
    const fresh = await import('@/api/client');

    expect(() => fresh.useApi()).toThrow(/configureApi/);
    expect(useApi).toBeTypeOf('function');
  });
});
