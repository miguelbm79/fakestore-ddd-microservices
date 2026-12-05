import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import type { CartUseCases } from '../../application/cart/cart-use-cases.js';
import { createErrorHandler } from './middlewares/error-handler.js';
import { notFoundHandler } from './middlewares/not-found.js';
import { requestContextMiddleware } from './middlewares/request-context.js';
import { createRequestLogger } from './middlewares/request-logger.js';
import { createCartRouter } from './routes/cart.routes.js';
import { createHealthRouter } from './routes/health.routes.js';

const JSON_BODY_LIMIT = '100kb';

export interface AppDependencies {
  readonly logger: Logger;
  readonly serviceName: string;
  readonly cart: CartUseCases;
  readonly checkReadiness: () => Promise<void>;
}

/**
 * Builds the Express application without starting it.
 * Keeping creation separate from `listen()` lets tests exercise the app in memory.
 */
export function createApp(dependencies: AppDependencies): Express {
  const { logger, serviceName, cart, checkReadiness } = dependencies;
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(createRequestLogger(logger));
  app.use(requestContextMiddleware);
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use('/health', createHealthRouter({ serviceName, checkReadiness }));
  app.use(createCartRouter(cart));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
