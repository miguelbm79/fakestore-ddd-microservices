import type { Logger } from 'pino';

import { UpstreamServiceError, UpstreamUnavailableError } from '@fakestore/service-kit/errors';
import { stripTrailingSlashes } from '@fakestore/service-kit/http';
import {
  type CircuitBreaker,
  CircuitOpenError,
  withRetry,
} from '@fakestore/service-kit/resilience';

const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;
const MAX_RETRY_DELAY_MS = 2_000;
const MS_PER_SECOND = 1_000;

export interface FakeStoreClientOptions {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly retryBaseDelayMs: number;
  readonly circuitBreaker: CircuitBreaker;
  readonly logger: Logger;
}

export interface FakeStoreResponse {
  readonly status: number;
  /** Parsed JSON, the raw text when it is not JSON, or undefined when empty. */
  readonly body: unknown;
}

/** Fake Store itself is failing (5xx/429): worth retrying and counted by the circuit breaker. */
export class FakeStoreUnavailableError extends Error {
  constructor(public readonly status: number) {
    super(`Fake Store responded with HTTP ${String(status)}.`);
    this.name = 'FakeStoreUnavailableError';
  }
}

function parseBody(text: string): unknown {
  if (text.trim() === '') {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Fake Store answers some errors as plain text, e.g. "username or password is incorrect".
    return text;
  }
}

function isRetryable(error: unknown): boolean {
  return !(error instanceof CircuitOpenError);
}

function toApplicationError(error: unknown): Error {
  if (error instanceof CircuitOpenError) {
    return new UpstreamUnavailableError(
      'The identity provider is temporarily unavailable. Please try again later.',
      Math.ceil(error.retryAfterMs / MS_PER_SECOND),
    );
  }
  return new UpstreamServiceError('The identity provider failed to respond.', { cause: error });
}

/**
 * HTTP client for Fake Store. Transport problems (network, timeouts, 5xx, 429) throw and go
 * through retry and circuit breaker; any other status (200, 401, 404...) is returned to the
 * adapter, which decides what it means.
 */
export class FakeStoreClient {
  private readonly baseUrl: string;

  constructor(private readonly options: FakeStoreClientOptions) {
    this.baseUrl = stripTrailingSlashes(options.baseUrl);
  }

  public async request(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<FakeStoreResponse> {
    try {
      return await withRetry(
        () => this.options.circuitBreaker.execute(() => this.send(method, path, body)),
        {
          retries: this.options.maxRetries,
          baseDelayMs: this.options.retryBaseDelayMs,
          maxDelayMs: MAX_RETRY_DELAY_MS,
          shouldRetry: isRetryable,
          onRetry: (error, attempt, delayMs) => {
            this.options.logger.warn(
              { err: error, path, attempt, delayMs },
              'Retrying Fake Store request',
            );
          },
        },
      );
    } catch (error) {
      throw toApplicationError(error);
    }
  }

  private async send(method: string, path: string, body: unknown): Promise<FakeStoreResponse> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(this.options.timeoutMs),
    });

    if (response.status >= FIRST_SERVER_ERROR || response.status === TOO_MANY_REQUESTS) {
      throw new FakeStoreUnavailableError(response.status);
    }
    return { status: response.status, body: parseBody(await response.text()) };
  }
}
