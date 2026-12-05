import { createLogger } from '@fakestore/service-kit/logging';
import { registerProcessHandlers, startHttpServer } from '@fakestore/service-kit/server';

import { loadConfig } from './config/env.js';
import { createGatewayApp } from './http/app.js';
import { loadOpenApiDocument } from './http/routes/docs.routes.js';
import { JwksTokenVerifier } from './security/token-verifier.js';

/** Composition root: config -> logger -> token verifier (JWKS) -> HTTP server. */
function bootstrap(): void {
  const config = loadConfig();
  const logger = createLogger({
    serviceName: config.serviceName,
    level: config.logLevel,
    pretty: config.nodeEnv === 'development',
  });
  registerProcessHandlers(logger);

  const tokenVerifier = JwksTokenVerifier.fromJwksUrl(config.jwt.jwksUrl, {
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
  const app = createGatewayApp({
    config,
    logger,
    tokenVerifier,
    openApiDocument: loadOpenApiDocument(),
  });
  startHttpServer(app, { port: config.port, logger, logContext: { services: config.services } });
}

bootstrap();
