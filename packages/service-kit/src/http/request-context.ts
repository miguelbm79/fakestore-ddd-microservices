import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';

import { getRequestId } from './problem-details.js';

export interface RequestContext {
  readonly requestId: string;
}

/** Correlation header shared by every service. */
export const REQUEST_ID_HEADER = 'x-request-id';

const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Keeps per-request data (the correlation id) available to any code that runs while the
 * request is handled, without passing it through every function. HTTP clients read it to
 * forward `x-request-id`, so one request can be traced across services.
 */
export function runWithRequestContext<T>(context: RequestContext, callback: () => T): T {
  return storage.run(context, callback);
}

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/** Runs the rest of the request inside a context that carries its correlation id. */
export const requestContextMiddleware: RequestHandler = (req, _res, next) => {
  runWithRequestContext({ requestId: getRequestId(req) ?? randomUUID() }, next);
};
