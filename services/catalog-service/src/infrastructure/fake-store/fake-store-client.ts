import type { Logger } from 'pino';

import { UpstreamServiceError, UpstreamUnavailableError } from '../../shared/errors/app-error.js';
import { CircuitOpenError, type CircuitBreaker } from '../resilience/circuit-breaker.js';
import { withRetry } from '../resilience/retry.js';
import {
  FakeStoreHttpError,
  FakeStoreInvalidResponseError,
  isRetryableFakeStoreError,
} from './fake-store-errors.js';

export type QueryParams = Readonly<Record<string, string | number | undefined>>;

export interface FakeStoreClientOptions {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly retryBaseDelayMs: number;
  readonly circuitBreaker: CircuitBreaker;
  readonly logger: Logger;
  /** Injectable for tests; defaults to the global fetch at call time. */
  readonly fetch?: typeof fetch;
}

const MAX_RETRY_DELAY_MS = 2_000;
const MS_PER_SECOND = 1_000;

function parseJsonBody(body: string): unknown {
  if (body.trim() === '') {
    return undefined;
  }
  try {
    return JSON.parse(body) as unknown;
  } catch (error) {
    throw new FakeStoreInvalidResponseError('Fake Store returned a body that is not valid JSON.', {
      cause: error,
    });
  }
}

/** Translates technical failures into errors the application layer understands. */
function toApplicationError(error: unknown): Error {
  if (error instanceof CircuitOpenError) {
    return new UpstreamUnavailableError(
      'The product catalog provider is temporarily unavailable. Please try again later.',
      Math.ceil(error.retryAfterMs / MS_PER_SECOND),
    );
  }
  return new UpstreamServiceError('The product catalog provider failed to respond correctly.', {
    cause: error,
  });
}

/**
 * Low-level HTTP client for Fake Store API. Every request goes through three policies,
 * from the outside in: retry -> circuit breaker -> timeout (per attempt).
 */
export class FakeStoreClient {
  private readonly baseUrl: string;

  constructor(private readonly options: FakeStoreClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  /** GETs a JSON resource. Resolves `undefined` when Fake Store answers with an empty body. */
  public async getJson(path: string, query: QueryParams = {}): Promise<unknown> {
    const url = this.buildUrl(path, query);
    try {
      return await withRetry(() => this.options.circuitBreaker.execute(() => this.request(url)), {
        retries: this.options.maxRetries,
        baseDelayMs: this.options.retryBaseDelayMs,
        maxDelayMs: MAX_RETRY_DELAY_MS,
        shouldRetry: isRetryableFakeStoreError,
        onRetry: (error, attempt, delayMs) => {
          this.options.logger.warn(
            { err: error, url: url.href, attempt, delayMs },
            'Retrying Fake Store request',
          );
        },
      });
    } catch (error) {
      throw toApplicationError(error);
    }
  }

  private buildUrl(path: string, query: QueryParams): URL {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
    return url;
  }

  private async request(url: URL): Promise<unknown> {
    const fetchFn = this.options.fetch ?? globalThis.fetch;
    const startedAt = performance.now();

    const response = await fetchFn(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(this.options.timeoutMs),
    });
    const body = await response.text();

    this.options.logger.debug(
      {
        url: url.href,
        status: response.status,
        durationMs: Math.round(performance.now() - startedAt),
      },
      'Fake Store response received',
    );

    if (!response.ok) {
      throw new FakeStoreHttpError(response.status, url.pathname);
    }
    return parseJsonBody(body);
  }
}
