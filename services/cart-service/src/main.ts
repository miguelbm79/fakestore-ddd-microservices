import type { Logger } from 'pino';

import { createCartModule } from './composition-root.js';
import { loadConfig } from './infrastructure/config/env.js';
import { createLogger } from './infrastructure/logging/logger.js';
import { runMigrations } from './infrastructure/persistence/migrator.js';
import { PgDatabase } from './infrastructure/persistence/pg-database.js';
import { registerGracefulShutdown } from './infrastructure/server/graceful-shutdown.js';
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

/**
 * Composition root and startup sequence:
 * config -> logger -> database -> migrations -> use cases -> HTTP server.
 * Any failure before the server listens stops the process (fail fast).
 */
async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({
    serviceName: config.serviceName,
    level: config.logLevel,
    pretty: config.nodeEnv === 'development',
  });
  registerProcessHandlers(logger);

  const database = new PgDatabase({
    connectionString: config.database.url,
    maxConnections: config.database.poolMax,
  });
  if (config.database.migrateOnStart) {
    await runMigrations(database, logger);
  }

  const app = createApp({
    logger,
    serviceName: config.serviceName,
    cart: createCartModule({ config, logger, database }),
    checkReadiness: async () => {
      await database.query('SELECT 1');
    },
  });

  const server = app.listen(config.port, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'Failed to start HTTP server');
      process.exit(1);
    }
    logger.info({ port: config.port, env: config.nodeEnv }, 'HTTP server listening');
  });
  registerGracefulShutdown(server, logger, { onShutdown: () => database.close() });
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(`cart-service failed to start: ${String(error)}\n`);
  process.exit(1);
});
