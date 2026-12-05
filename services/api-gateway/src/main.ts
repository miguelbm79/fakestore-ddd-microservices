import { loadConfig } from './config/env.js';
import { createGatewayApp } from './http/app.js';
import { createLogger } from './logging/logger.js';
import { JwksTokenVerifier } from './security/token-verifier.js';
import { registerGracefulShutdown } from './server/graceful-shutdown.js';

/** Composition root: config -> logger -> token verifier (JWKS) -> HTTP server. */
function bootstrap(): void {
  const config = loadConfig();
  const logger = createLogger({
    serviceName: config.serviceName,
    level: config.logLevel,
    pretty: config.nodeEnv === 'development',
  });

  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled promise rejection');
    process.exit(1);
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    process.exit(1);
  });

  const tokenVerifier = JwksTokenVerifier.fromJwksUrl(config.jwt.jwksUrl, {
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
  const app = createGatewayApp({ config, logger, tokenVerifier });

  const server = app.listen(config.port, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'Failed to start HTTP server');
      process.exit(1);
    }
    logger.info({ port: config.port, services: config.services }, 'API gateway listening');
  });
  registerGracefulShutdown(server, logger);
}

bootstrap();
