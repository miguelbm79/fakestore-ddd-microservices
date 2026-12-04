import type { Logger } from 'pino';

import type { CatalogUseCases } from './application/catalog/catalog-use-cases.js';
import { GetProductUseCase } from './application/catalog/get-product.use-case.js';
import { ListCategoriesUseCase } from './application/catalog/list-categories.use-case.js';
import { ListProductsByCategoryUseCase } from './application/catalog/list-products-by-category.use-case.js';
import { ListProductsUseCase } from './application/catalog/list-products.use-case.js';
import { CachedCategoryRepository } from './infrastructure/cache/cached-category-repository.js';
import { CachedProductRepository } from './infrastructure/cache/cached-product-repository.js';
import type { AppConfig } from './infrastructure/config/env.js';
import { FakeStoreCategoryRepository } from './infrastructure/fake-store/fake-store-category-repository.js';
import { FakeStoreClient } from './infrastructure/fake-store/fake-store-client.js';
import { isFakeStoreOutage } from './infrastructure/fake-store/fake-store-errors.js';
import { FakeStoreProductRepository } from './infrastructure/fake-store/fake-store-product-repository.js';
import { CircuitBreaker } from './infrastructure/resilience/circuit-breaker.js';

export interface CompositionOptions {
  readonly config: AppConfig;
  readonly logger: Logger;
}

function createFakeStoreClient({ config, logger }: CompositionOptions): FakeStoreClient {
  const circuitBreaker = new CircuitBreaker({
    ...config.fakeStore.circuitBreaker,
    isFailure: isFakeStoreOutage,
    onStateChange: (from, to) => {
      logger.warn({ from, to }, 'Fake Store circuit breaker changed state');
    },
  });

  return new FakeStoreClient({
    baseUrl: config.fakeStore.baseUrl,
    timeoutMs: config.fakeStore.timeoutMs,
    maxRetries: config.fakeStore.maxRetries,
    retryBaseDelayMs: config.fakeStore.retryBaseDelayMs,
    circuitBreaker,
    logger,
  });
}

/**
 * Wires concrete adapters into the use cases (dependency injection by hand).
 * Swapping Fake Store for a database would only change this function.
 */
export function createCatalogUseCases(options: CompositionOptions): CatalogUseCases {
  const { config, logger } = options;
  const client = createFakeStoreClient(options);

  const products = new CachedProductRepository(
    new FakeStoreProductRepository(client, logger),
    config.cache,
  );
  const categories = new CachedCategoryRepository(
    new FakeStoreCategoryRepository(client, logger),
    config.cache,
  );

  return {
    listProducts: new ListProductsUseCase(products),
    getProduct: new GetProductUseCase(products),
    listCategories: new ListCategoriesUseCase(categories),
    listProductsByCategory: new ListProductsByCategoryUseCase({ products, categories }),
  };
}
