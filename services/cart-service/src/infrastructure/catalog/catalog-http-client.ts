import type { Logger } from 'pino';
import { z } from 'zod';

import type { ProductCatalog } from '../../application/ports.js';
import type { ProductSnapshot } from '../../domain/cart/cart-item.js';
import { ProductId } from '../../domain/cart/identifiers.js';
import { Money } from '../../domain/shared/money.js';
import { UpstreamServiceError, UpstreamUnavailableError } from '../../shared/errors/app-error.js';
import { currentRequestId, REQUEST_ID_HEADER } from '../../shared/request-context.js';
import { CircuitOpenError, type CircuitBreaker } from '../resilience/circuit-breaker.js';
import { withRetry } from '../resilience/retry.js';
import {
  CatalogHttpError,
  CatalogInvalidResponseError,
  isRetryableCatalogError,
} from './catalog-errors.js';

export interface CatalogHttpClientOptions {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly retryBaseDelayMs: number;
  readonly circuitBreaker: CircuitBreaker;
  readonly logger: Logger;
}

const NOT_FOUND = 404;
const MAX_RETRY_DELAY_MS = 1_000;
const MS_PER_SECOND = 1_000;

/** The part of the catalog's public contract the cart relies on (tolerant reader). */
const productResponseSchema = z.object({
  data: z.object({
    id: z.number(),
    title: z.string(),
    image: z.string(),
    price: z.object({ amountInCents: z.number(), currency: z.string() }),
  }),
});

function requestHeaders(): Record<string, string> {
  const requestId = currentRequestId();
  return {
    accept: 'application/json',
    ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}),
  };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    throw new CatalogInvalidResponseError('Catalog response is not valid JSON.', { cause: error });
  }
}

/** Translates the catalog's response into the cart's own concept of a product. */
function toSnapshot(body: unknown): ProductSnapshot {
  const parsed = productResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new CatalogInvalidResponseError(z.prettifyError(parsed.error));
  }
  const { id, title, image, price } = parsed.data.data;
  try {
    return {
      productId: ProductId.create(id),
      title,
      imageUrl: image,
      unitPrice: Money.fromCents(price.amountInCents, price.currency),
    };
  } catch (error) {
    throw new CatalogInvalidResponseError('Catalog returned an invalid product.', { cause: error });
  }
}

function toApplicationError(error: unknown): Error {
  if (error instanceof CircuitOpenError) {
    return new UpstreamUnavailableError(
      'The catalog service is temporarily unavailable. Please try again later.',
      Math.ceil(error.retryAfterMs / MS_PER_SECOND),
    );
  }
  return new UpstreamServiceError('The catalog service failed to respond correctly.', {
    cause: error,
  });
}

/**
 * Adapter for the ProductCatalog port: calls the catalog microservice over HTTP with
 * a timeout, retries and a circuit breaker, and forwards the request's correlation id.
 */
export class CatalogHttpClient implements ProductCatalog {
  private readonly baseUrl: string;

  constructor(private readonly options: CatalogHttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  public async findProduct(productId: ProductId): Promise<ProductSnapshot | null> {
    try {
      return await withRetry(
        () => this.options.circuitBreaker.execute(() => this.request(productId)),
        {
          retries: this.options.maxRetries,
          baseDelayMs: this.options.retryBaseDelayMs,
          maxDelayMs: MAX_RETRY_DELAY_MS,
          shouldRetry: isRetryableCatalogError,
          onRetry: (error, attempt, delayMs) => {
            this.options.logger.warn(
              { err: error, productId: productId.value, attempt, delayMs },
              'Retrying catalog request',
            );
          },
        },
      );
    } catch (error) {
      throw toApplicationError(error);
    }
  }

  private async request(productId: ProductId): Promise<ProductSnapshot | null> {
    const response = await fetch(`${this.baseUrl}/products/${productId.toString()}`, {
      headers: requestHeaders(),
      signal: AbortSignal.timeout(this.options.timeoutMs),
    });

    if (response.status === NOT_FOUND) {
      return null;
    }
    if (!response.ok) {
      throw new CatalogHttpError(response.status);
    }
    return toSnapshot(await readJson(response));
  }
}
