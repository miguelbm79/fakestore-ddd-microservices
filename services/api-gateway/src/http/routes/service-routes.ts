import { ServerResponse } from 'node:http';

import type { Request, RequestHandler } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import type { Logger } from 'pino';

import type { ServiceUrls } from '../../config/env.js';
import { REQUEST_ID_HEADER } from '../middlewares/request-logger.js';
import { buildProblem, getRequestId, sendProblem } from '../problem-details.js';

const BAD_GATEWAY = 502;
const GATEWAY_TIMEOUT = 504;

export interface ServiceRoute {
  readonly service: keyof ServiceUrls;
  /** Public path prefixes; "/api" is removed before forwarding. */
  readonly paths: readonly string[];
  readonly requiresAuthentication: boolean;
}

/** The public API surface. Anything not listed here is not reachable from outside. */
export const SERVICE_ROUTES: readonly ServiceRoute[] = [
  { service: 'identity', paths: ['/api/auth'], requiresAuthentication: false },
  { service: 'identity', paths: ['/api/users'], requiresAuthentication: true },
  {
    service: 'catalog',
    paths: ['/api/products', '/api/categories'],
    requiresAuthentication: false,
  },
  { service: 'cart', paths: ['/api/cart'], requiresAuthentication: true },
];

/**
 * When proxyTimeout expires, the proxy destroys the outgoing request, which surfaces as
 * ECONNRESET ("socket hang up"); ETIMEDOUT comes from the operating system.
 */
function isTimeout(error: Error): boolean {
  const { code } = error as NodeJS.ErrnoException;
  return code === 'ETIMEDOUT' || code === 'ECONNRESET';
}

export interface ProxyOptions {
  readonly target: string;
  readonly timeoutMs: number;
  readonly logger: Logger;
}

/**
 * Forwards matching requests to a service, streaming bodies untouched. It propagates the
 * correlation id and answers 502/504 with Problem Details when the service fails.
 */
export function createServiceProxy(
  route: ServiceRoute,
  { target, timeoutMs, logger }: ProxyOptions,
): RequestHandler {
  return createProxyMiddleware<Request>({
    target,
    changeOrigin: true,
    xfwd: true,
    pathFilter: [...route.paths],
    pathRewrite: { '^/api': '' },
    proxyTimeout: timeoutMs,
    on: {
      proxyReq: (proxyReq, req) => {
        const requestId = getRequestId(req);
        if (requestId) {
          proxyReq.setHeader(REQUEST_ID_HEADER, requestId);
        }
      },
      error: (error, req, res) => {
        logger.warn(
          { err: error, service: route.service, requestId: getRequestId(req) },
          'Proxy error',
        );
        if (!(res instanceof ServerResponse) || res.headersSent) {
          res.end();
          return;
        }
        const status = isTimeout(error) ? GATEWAY_TIMEOUT : BAD_GATEWAY;
        sendProblem(
          res as Parameters<typeof sendProblem>[0],
          buildProblem(req, {
            status,
            code: status === GATEWAY_TIMEOUT ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE',
            detail: `The ${route.service} service is not responding.`,
          }),
        );
      },
    },
  });
}
