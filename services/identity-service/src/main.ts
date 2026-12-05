import type { Logger } from 'pino';

import { createIdentityModule } from './composition-root.js';
import { loadConfig } from './infrastructure/config/env.js';
import { createLogger } from './infrastructure/logging/logger.js';
import { registerGracefulShutdown } from './infrastructure/server/graceful-shutdown.js';
import { loadSigningKey } from './infrastructure/security/signing-key.js';
import { createApp } from './interfaces/http/app.js';

function registerProcessHandlers(logger: Logger): void {
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled promise rejection');
    process.exit(1);
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    process.exit(1);
  });
}

/** Composition root: config -> logger -> signing key -> use cases -> HTTP server. */
async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({
    serviceName: config.serviceName,
    level: config.logLevel,
    pretty: config.nodeEnv === 'development',
  });
  registerProcessHandlers(logger);

  const signingKey = await loadSigningKey(config.jwt.privateKeyPem, logger);
  const app = createApp({
    logger,
    serviceName: config.serviceName,
    identity: createIdentityModule({ config, logger, signingKey }),
  });

  const server = app.listen(config.port, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'Failed to start HTTP server');
      process.exit(1);
    }
    logger.info({ port: config.port, env: config.nodeEnv }, 'HTTP server listening');
  });
  registerGracefulShutdown(server, logger);
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(`identity-service failed to start: ${String(error)}\n`);
  process.exit(1);
});
