import { CircuitOpenError } from '@fakestore/service-kit/resilience';

const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;

export class FakeStoreHttpError extends Error {
  constructor(
    public readonly status: number,
    path: string,
  ) {
    super(`Fake Store responded with HTTP ${String(status)} for ${path}.`);
    this.name = 'FakeStoreHttpError';
  }
}

export class FakeStoreInvalidResponseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FakeStoreInvalidResponseError';
  }
}

/**
 * True when the error suggests Fake Store itself is unhealthy: network failures,
 * timeouts, 5xx and 429. A 404 or a malformed payload is not an outage.
 */
export function isFakeStoreOutage(error: unknown): boolean {
  if (error instanceof FakeStoreHttpError) {
    return error.status >= FIRST_SERVER_ERROR || error.status === TOO_MANY_REQUESTS;
  }
  return !(error instanceof FakeStoreInvalidResponseError);
}

/** Outages are worth retrying, unless the circuit breaker already rejected the call. */
export function isRetryableFakeStoreError(error: unknown): boolean {
  return !(error instanceof CircuitOpenError) && isFakeStoreOutage(error);
}
