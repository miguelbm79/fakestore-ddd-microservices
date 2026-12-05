import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';

import { buildProblem, getRequestId, sendProblem } from '@fakestore/service-kit/http';

import { HttpError } from '../http-error.js';

const UNAUTHORIZED = 401;
const INTERNAL_SERVER_ERROR = 500;

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} does not exist.`));
};

/** Errors produced by the gateway itself (proxied responses pass through untouched). */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    if (error instanceof HttpError) {
      if (error.status === UNAUTHORIZED) {
        // RFC 6750: tell the client which authentication scheme is expected.
        res.setHeader('WWW-Authenticate', 'Bearer realm="fakestore", error="invalid_token"');
      }
      sendProblem(
        res,
        buildProblem(req, { status: error.status, code: error.code, detail: error.message }),
      );
      return;
    }

    logger.error({ err: error, requestId: getRequestId(req) }, 'Unhandled error');
    sendProblem(
      res,
      buildProblem(req, {
        status: INTERNAL_SERVER_ERROR,
        code: 'INTERNAL_ERROR',
        detail: 'An unexpected error occurred.',
      }),
    );
  };
}
