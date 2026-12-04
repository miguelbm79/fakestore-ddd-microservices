import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';

import { AppError, ValidationError, type ErrorCode } from '../../../shared/errors/app-error.js';
import { buildProblem, getRequestId, sendProblem } from '../problem-details.js';

const HTTP_STATUS_BY_ERROR_CODE: Readonly<Record<ErrorCode, number>> = {
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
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

/**
 * Single place that translates errors into HTTP responses.
 * Expected errors keep their message; unexpected ones are logged and hidden from the client.
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    if (error instanceof AppError) {
      const issues = error instanceof ValidationError ? error.issues : [];
      sendProblem(
        res,
        buildProblem(req, {
          status: HTTP_STATUS_BY_ERROR_CODE[error.code],
          code: error.code,
          detail: error.message,
          errors: issues,
        }),
      );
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
