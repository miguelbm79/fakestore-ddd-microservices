import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import { createErrorHandler } from './middlewares/error-handler.js';
import { notFoundHandler } from './middlewares/not-found.js';
import { createRequestLogger } from './middlewares/request-logger.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createIdentityRouter, type IdentityRouterDependencies } from './routes/identity.routes.js';

const JSON_BODY_LIMIT = '10kb';

export interface AppDependencies {
  readonly logger: Logger;
  readonly serviceName: string;
  readonly identity: IdentityRouterDependencies;
}

/** Builds the Express application without starting it (testable in memory). */
export function createApp({ logger, serviceName, identity }: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use('/health', createHealthRouter({ serviceName }));
  app.use(createIdentityRouter(identity));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
