import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import {
  createErrorHandler,
  createHealthRouter,
  createRequestLogger,
  notFoundHandler,
} from '@fakestore/service-kit/http';

import type { CatalogUseCases } from '../../application/catalog/catalog-use-cases.js';
import { createCatalogRouter } from './routes/catalog.routes.js';

const JSON_BODY_LIMIT = '100kb';

export interface AppDependencies {
  readonly logger: Logger;
  readonly serviceName: string;
  readonly catalog: CatalogUseCases;
}

/**
 * Builds the Express application without starting it.
 * Keeping creation separate from `listen()` lets tests exercise the app in memory.
 */
export function createApp({ logger, serviceName, catalog }: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use('/health', createHealthRouter({ serviceName }));
  app.use(createCatalogRouter(catalog));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
