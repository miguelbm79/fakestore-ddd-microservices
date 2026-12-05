import type { ErrorRequestHandler, Request, Response } from 'express';
import type { Logger } from 'pino';

import {
  AppError,
  UpstreamUnavailableError,
  ValidationError,
  type ErrorCode,
} from '../../../shared/errors/app-error.js';
import { buildProblem, getRequestId, sendProblem } from '../problem-details.js';

const HTTP_STATUS_BY_ERROR_CODE: Readonly<Record<ErrorCode, number>> = {
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  CONFLICT: 409,
  DOMAIN_RULE_VIOLATION: 422,
  UPSTREAM_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
};

const INTERNAL_SERVER_ERROR = 500;
const MIN_CLIENT_ERROR_STATUS = 400;
const MAX_CLIENT_ERROR_STATUS = 499;

/** Errors raised by Express/body-parser for bad client input (e.g. malformed JSON). */
interface HttpClientError {
  readonly status: number;
  readonly expose: true;
  readonly message: string;
}

function isHttpClientError(error: unknown): error is HttpClientError {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { status, expose } = error as Partial<HttpClientError>;
  return (
    typeof status === 'number' &&
    status >= MIN_CLIENT_ERROR_STATUS &&
    status <= MAX_CLIENT_ERROR_STATUS &&
    expose === true
  );
}

function sendAppError(error: AppError, req: Request, res: Response, logger: Logger): void {
  const status = HTTP_STATUS_BY_ERROR_CODE[error.code];

  if (status >= INTERNAL_SERVER_ERROR) {
    logger.warn({ err: error, requestId: getRequestId(req) }, 'Upstream dependency failed');
  }
  if (error instanceof UpstreamUnavailableError) {
    res.setHeader('Retry-After', String(error.retryAfterSeconds));
  }

  sendProblem(
    res,
    buildProblem(req, {
      status,
      code: error.code,
      detail: error.message,
      errors: error instanceof ValidationError ? error.issues : [],
    }),
  );
}

/**
 * Single place that translates errors into HTTP responses.
 * Expected errors keep their message; unexpected ones are logged and hidden from the client.
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    if (error instanceof AppError) {
      sendAppError(error, req, res, logger);
      return;
    }

    if (isHttpClientError(error)) {
      sendProblem(
        res,
        buildProblem(req, { status: error.status, code: 'BAD_REQUEST', detail: error.message }),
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
