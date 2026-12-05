import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import { createRequestLogger, REQUEST_ID_HEADER } from '@fakestore/service-kit/http';

import type { GatewayConfig } from '../config/env.js';
import type { TokenVerifier } from '../security/token-verifier.js';
import { createAuthenticate, stripIdentityHeaders } from './middlewares/authentication.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createRateLimiter } from './middlewares/rate-limit.js';
import { createDocsRouter, type OpenApiDocument } from './routes/docs.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createServiceProxy, SERVICE_ROUTES } from './routes/service-routes.js';

export interface GatewayDependencies {
  readonly config: GatewayConfig;
  readonly logger: Logger;
  readonly tokenVerifier: TokenVerifier;
  readonly openApiDocument: OpenApiDocument;
}

function applyEdgeMiddleware(app: Express, { config, logger }: GatewayDependencies): void {
  if (config.trustProxyHops > 0) {
    app.set('trust proxy', config.trustProxyHops);
  }
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: [...config.corsAllowedOrigins],
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['authorization', 'content-type', REQUEST_ID_HEADER],
      exposedHeaders: [REQUEST_ID_HEADER, 'retry-after', 'ratelimit', 'ratelimit-policy'],
      maxAge: 600,
    }),
  );
  app.use(createRequestLogger(logger));
  app.use(stripIdentityHeaders);
}

function applyRateLimits(app: Express, { config }: GatewayDependencies): void {
  app.use(
    '/api',
    createRateLimiter({
      windowMs: config.rateLimit.windowMs,
      limit: config.rateLimit.maxRequests,
      message: 'Too many requests. Please slow down.',
    }),
  );
  app.post(
    '/api/auth/login',
    createRateLimiter({
      windowMs: config.rateLimit.loginWindowMs,
      limit: config.rateLimit.loginMaxFailures,
      message: 'Too many failed login attempts. Please try again later.',
      onlyFailures: true,
    }),
  );
}

/**
 * The gateway has no business logic. In order: security headers, CORS, logging and
 * correlation id, identity-header stripping, rate limits, authentication on protected
 * routes, and finally the proxy to each service. It never parses request bodies; they
 * are streamed to the services as they arrive.
 */
export function createGatewayApp(dependencies: GatewayDependencies): Express {
  const { config, logger, tokenVerifier, openApiDocument } = dependencies;
  const app = express();

  applyEdgeMiddleware(app, dependencies);
  app.use(
    '/health',
    createHealthRouter({
      serviceName: config.serviceName,
      services: config.services,
      timeoutMs: config.healthCheckTimeoutMs,
    }),
  );
  app.use(createDocsRouter(openApiDocument));
  applyRateLimits(app, dependencies);

  const authenticate = createAuthenticate(tokenVerifier);
  for (const route of SERVICE_ROUTES) {
    if (route.requiresAuthentication) {
      app.use([...route.paths], authenticate);
    }
    app.use(
      createServiceProxy(route, {
        target: config.services[route.service],
        timeoutMs: config.proxyTimeoutMs,
        logger,
      }),
    );
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
