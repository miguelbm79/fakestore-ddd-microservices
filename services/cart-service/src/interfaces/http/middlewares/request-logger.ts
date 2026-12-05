import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import { REQUEST_ID_HEADER } from '../../../shared/request-context.js';

/** Only trust incoming ids with a safe shape, to avoid log injection. */
const SAFE_REQUEST_ID = /^[\w-]{8,64}$/;
const SERVER_ERROR_STATUS = 500;
const CLIENT_ERROR_STATUS = 400;

interface LoggedRequest {
  readonly id: unknown;
  readonly method: string;
  readonly url: string;
}

interface LoggedResponse {
  readonly statusCode: number;
}

/**
 * Keep request logs short and safe: no headers, cookies or bodies, only what is needed
 * to find and correlate a request.
 */
const serializers = {
  req: ({ id, method, url }: LoggedRequest) => ({ id, method, url }),
  res: ({ statusCode }: LoggedResponse) => ({ statusCode }),
};

export function resolveRequestId(incoming: string | string[] | undefined): string {
  return typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

/**
 * Logs every request and assigns it a correlation id (x-request-id),
 * reused from the caller when present so a request can be traced across services.
 */
export function createRequestLogger(logger: Logger): RequestHandler {
  return pinoHttp({
    logger,
    serializers,
    genReqId: (req, res) => {
      const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
      res.setHeader(REQUEST_ID_HEADER, requestId);
      return requestId;
    },
    autoLogging: { ignore: (req) => req.url.startsWith('/health') },
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= SERVER_ERROR_STATUS) {
        return 'error';
      }
      return res.statusCode >= CLIENT_ERROR_STATUS ? 'warn' : 'info';
    },
  });
}
