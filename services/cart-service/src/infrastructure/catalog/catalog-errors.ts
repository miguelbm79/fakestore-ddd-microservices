import { CircuitOpenError } from '@fakestore/service-kit/resilience';

const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;

export class CatalogHttpError extends Error {
  constructor(public readonly status: number) {
    super(`Catalog service responded with HTTP ${String(status)}.`);
    this.name = 'CatalogHttpError';
  }
}

export class CatalogInvalidResponseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CatalogInvalidResponseError';
  }
}

/** Network failures, timeouts, 5xx and 429 mean the catalog is unhealthy. */
export function isCatalogOutage(error: unknown): boolean {
  if (error instanceof CatalogHttpError) {
    return error.status >= FIRST_SERVER_ERROR || error.status === TOO_MANY_REQUESTS;
  }
  return !(error instanceof CatalogInvalidResponseError);
}

export function isRetryableCatalogError(error: unknown): boolean {
  return !(error instanceof CircuitOpenError) && isCatalogOutage(error);
}
