import { createCatalogUseCases } from './composition-root.js';
import { loadConfig } from './infrastructure/config/env.js';
import { createLogger } from './infrastructure/logging/logger.js';
import { registerGracefulShutdown } from './infrastructure/server/graceful-shutdown.js';
import { createApp } from './interfaces/http/app.js';

/**
 * Composition root: the only place where concrete implementations are created
 * and wired together. Every other module receives its dependencies as parameters.
 */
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

  const app = createApp({
    logger,
    serviceName: config.serviceName,
    catalog: createCatalogUseCases({ config, logger }),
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

bootstrap();
