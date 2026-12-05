import { describe, expect, it } from 'vitest';

import {
  InvalidConfigurationError,
  SERVICE_NAME,
  loadConfig,
} from '../../../../src/infrastructure/config/env.js';

const DATABASE_URL = 'postgres://cart:cart@localhost:5433/cart';

describe('loadConfig', () => {
  it('applies defaults to everything except the database URL', () => {
    const config = loadConfig({ DATABASE_URL });

    expect(config).toEqual({
      serviceName: SERVICE_NAME,
      nodeEnv: 'development',
      port: 3002,
      logLevel: 'info',
      database: { url: DATABASE_URL, poolMax: 10, migrateOnStart: true },
      catalog: {
        baseUrl: 'http://localhost:3001',
        timeoutMs: 2000,
        maxRetries: 1,
        retryBaseDelayMs: 100,
        circuitBreaker: { failureThreshold: 5, resetTimeoutMs: 30_000 },
      },
    });
    expect(Object.isFrozen(config.catalog.circuitBreaker)).toBe(true);
  });

  it('parses provided variables', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://user:secret@db:5432/cart',
      DATABASE_MIGRATE_ON_START: 'false',
      CATALOG_SERVICE_URL: 'http://catalog-service:3001',
    });

    expect(config.database.migrateOnStart).toBe(false);
    expect(config.catalog.baseUrl).toBe('http://catalog-service:3001');
  });

  it.each([
    { name: 'a missing database URL', environment: {} },
    { name: 'a non PostgreSQL URL', environment: { DATABASE_URL: 'mysql://localhost/cart' } },
    {
      name: 'an invalid boolean',
      environment: { DATABASE_URL, DATABASE_MIGRATE_ON_START: 'maybe' },
    },
    {
      name: 'an invalid catalog URL',
      environment: { DATABASE_URL, CATALOG_SERVICE_URL: 'catalog' },
    },
  ])('fails fast with $name', ({ environment }) => {
    expect(() => loadConfig(environment)).toThrow(InvalidConfigurationError);
  });
});
