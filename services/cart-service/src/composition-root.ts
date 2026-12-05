import type { Logger } from 'pino';

import type { CartUseCases } from './application/cart/cart-use-cases.js';
import { createCartUseCases } from './application/cart/create-cart-use-cases.js';
import { systemClock } from './application/ports.js';
import { isCatalogOutage } from './infrastructure/catalog/catalog-errors.js';
import { CatalogHttpClient } from './infrastructure/catalog/catalog-http-client.js';
import type { AppConfig } from './infrastructure/config/env.js';
import { LoggingEventPublisher } from './infrastructure/events/logging-event-publisher.js';
import type { Database } from './infrastructure/persistence/database.js';
import { PostgresCartRepository } from './infrastructure/persistence/postgres-cart-repository.js';
import { CircuitBreaker } from './infrastructure/resilience/circuit-breaker.js';

export interface CompositionOptions {
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly database: Database;
}

function createCatalogClient({ config, logger }: CompositionOptions): CatalogHttpClient {
  const circuitBreaker = new CircuitBreaker({
    ...config.catalog.circuitBreaker,
    isFailure: isCatalogOutage,
    onStateChange: (from, to) => {
      logger.warn({ from, to }, 'Catalog circuit breaker changed state');
    },
  });

  return new CatalogHttpClient({
    baseUrl: config.catalog.baseUrl,
    timeoutMs: config.catalog.timeoutMs,
    maxRetries: config.catalog.maxRetries,
    retryBaseDelayMs: config.catalog.retryBaseDelayMs,
    circuitBreaker,
    logger,
  });
}

/** Wires the concrete adapters (PostgreSQL, catalog HTTP client, logger) into the use cases. */
export function createCartModule(options: CompositionOptions): CartUseCases {
  return createCartUseCases({
    carts: new PostgresCartRepository(options.database),
    catalog: createCatalogClient(options),
    events: new LoggingEventPublisher(options.logger),
    clock: systemClock,
  });
}
