import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ProductId } from '../../../src/domain/cart/identifiers.js';
import { isCatalogOutage } from '../../../src/infrastructure/catalog/catalog-errors.js';
import { CatalogHttpClient } from '../../../src/infrastructure/catalog/catalog-http-client.js';
import { CircuitBreaker } from '../../../src/infrastructure/resilience/circuit-breaker.js';
import { runWithRequestContext } from '../../../src/shared/request-context.js';
import {
  UpstreamServiceError,
  UpstreamUnavailableError,
} from '../../../src/shared/errors/app-error.js';
import {
  CATALOG_TEST_URL,
  catalogProduct,
  catalogServer,
  givenCatalogProducts,
  useCatalogServer,
} from '../../helpers/catalog-server.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

useCatalogServer({ beforeAll, afterEach, afterAll });

function buildClient(
  options: { maxRetries?: number; failureThreshold?: number } = {},
): CatalogHttpClient {
  return new CatalogHttpClient({
    baseUrl: `${CATALOG_TEST_URL}/`,
    timeoutMs: 200,
    maxRetries: options.maxRetries ?? 1,
    retryBaseDelayMs: 1,
    logger: createSilentLogger(),
    circuitBreaker: new CircuitBreaker({
      failureThreshold: options.failureThreshold ?? 10,
      resetTimeoutMs: 20_000,
      isFailure: isCatalogOutage,
    }),
  });
}

const productUrl = `${CATALOG_TEST_URL}/products/:id`;

describe('CatalogHttpClient', () => {
  it('translates the catalog response into a product snapshot', async () => {
    givenCatalogProducts({ 1: catalogProduct(1, 10_995, 'Backpack') });

    const snapshot = await buildClient().findProduct(ProductId.create(1));

    expect(snapshot?.title).toBe('Backpack');
    expect(snapshot?.unitPrice.amountInCents).toBe(10_995);
    expect(snapshot?.unitPrice.currency).toBe('USD');
    expect(snapshot?.imageUrl).toBe('https://fakestoreapi.com/img/1.png');
  });

  it('returns null when the catalog answers 404', async () => {
    givenCatalogProducts({});

    await expect(buildClient().findProduct(ProductId.create(42))).resolves.toBeNull();
  });

  it('forwards the correlation id of the current request', async () => {
    let forwarded: string | null = null;
    catalogServer.use(
      http.get(productUrl, ({ request }) => {
        forwarded = request.headers.get('x-request-id');
        return HttpResponse.json(catalogProduct(1, 100));
      }),
    );

    await runWithRequestContext({ requestId: 'trace-abc12345' }, () =>
      buildClient().findProduct(ProductId.create(1)),
    );

    expect(forwarded).toBe('trace-abc12345');
  });

  it('retries a transient failure', async () => {
    let calls = 0;
    catalogServer.use(
      http.get(productUrl, () => {
        calls++;
        return calls === 1
          ? new HttpResponse(null, { status: 503 })
          : HttpResponse.json(catalogProduct(1, 100));
      }),
    );

    await expect(buildClient().findProduct(ProductId.create(1))).resolves.not.toBeNull();
    expect(calls).toBe(2);
  });

  it.each([
    { name: 'a payload that breaks the contract', body: { data: { id: 1 } } },
    { name: 'a product with an invalid price', body: catalogProduct(1, -5) },
  ])('fails with UpstreamServiceError on $name', async ({ body }) => {
    catalogServer.use(http.get(productUrl, () => HttpResponse.json(body)));

    await expect(buildClient().findProduct(ProductId.create(1))).rejects.toThrow(
      UpstreamServiceError,
    );
  });

  it('fails with UpstreamServiceError when the body is not JSON', async () => {
    catalogServer.use(http.get(productUrl, () => new HttpResponse('<html>', { status: 200 })));

    await expect(buildClient().findProduct(ProductId.create(1))).rejects.toThrow(
      UpstreamServiceError,
    );
  });

  it('opens the circuit after repeated failures and fails fast', async () => {
    let calls = 0;
    catalogServer.use(
      http.get(productUrl, () => {
        calls++;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    const client = buildClient({ maxRetries: 0, failureThreshold: 2 });

    await expect(client.findProduct(ProductId.create(1))).rejects.toThrow(UpstreamServiceError);
    await expect(client.findProduct(ProductId.create(1))).rejects.toThrow(UpstreamServiceError);
    const error: unknown = await client
      .findProduct(ProductId.create(1))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UpstreamUnavailableError);
    expect((error as UpstreamUnavailableError).retryAfterSeconds).toBe(20);
    expect(calls).toBe(2);
  });
});
