import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  readonly requestId: string;
}

/** Correlation header shared by every service. */
export const REQUEST_ID_HEADER = 'x-request-id';

const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Keeps per-request data (the correlation id) available to any code that runs while the
 * request is handled, without passing it through every function. The catalog client reads
 * it to forward `x-request-id`, so one request can be traced across services.
 */
export function runWithRequestContext<T>(context: RequestContext, callback: () => T): T {
  return storage.run(context, callback);
}

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
