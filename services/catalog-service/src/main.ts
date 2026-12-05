import { createLogger } from '@fakestore/service-kit/logging';
import { registerProcessHandlers, startHttpServer } from '@fakestore/service-kit/server';

import { createCatalogUseCases } from './composition-root.js';
import { loadConfig } from './infrastructure/config/env.js';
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
  registerProcessHandlers(logger);

  const app = createApp({
    logger,
    serviceName: config.serviceName,
    catalog: createCatalogUseCases({ config, logger }),
  });
  startHttpServer(app, { port: config.port, logger, logContext: { env: config.nodeEnv } });
}

bootstrap();
