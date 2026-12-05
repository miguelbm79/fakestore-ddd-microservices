import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';

import { runWithRequestContext } from '../../../shared/request-context.js';
import { getRequestId } from '../problem-details.js';

/** Runs the rest of the request inside a context that carries its correlation id. */
export const requestContextMiddleware: RequestHandler = (req, _res, next) => {
  runWithRequestContext({ requestId: getRequestId(req) ?? randomUUID() }, next);
};
