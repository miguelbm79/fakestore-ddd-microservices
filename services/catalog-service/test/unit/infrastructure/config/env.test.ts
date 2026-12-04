import { describe, expect, it } from 'vitest';

import {
  InvalidConfigurationError,
  SERVICE_NAME,
  loadConfig,
} from '../../../../src/infrastructure/config/env.js';

describe('loadConfig', () => {
  it('applies defaults when variables are missing', () => {
    const config = loadConfig({});

    expect(config).toEqual({
      serviceName: SERVICE_NAME,
      nodeEnv: 'development',
      port: 3001,
      logLevel: 'info',
      fakeStore: {
        baseUrl: 'https://fakestoreapi.com',
        timeoutMs: 3000,
        maxRetries: 2,
        retryBaseDelayMs: 200,
        circuitBreaker: { failureThreshold: 5, resetTimeoutMs: 30_000 },
      },
      cache: { ttlMs: 300_000, maxEntries: 500 },
    });
  });

  it('parses provided variables', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      FAKE_STORE_BASE_URL: 'http://localhost:4000',
      FAKE_STORE_MAX_RETRIES: '0',
      CATALOG_CACHE_TTL_SECONDS: '10',
    });

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(8080);
    expect(config.logLevel).toBe('warn');
    expect(config.fakeStore.baseUrl).toBe('http://localhost:4000');
    expect(config.fakeStore.maxRetries).toBe(0);
    expect(config.cache.ttlMs).toBe(10_000);
  });

  it('returns a deeply immutable object', () => {
    const config = loadConfig({});

    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.fakeStore.circuitBreaker)).toBe(true);
  });

  it.each([
    { name: 'a non numeric port', environment: { PORT: 'abc' } },
    { name: 'a port out of range', environment: { PORT: '70000' } },
    { name: 'an unknown log level', environment: { LOG_LEVEL: 'verbose' } },
    { name: 'an unknown environment', environment: { NODE_ENV: 'staging' } },
    { name: 'an invalid Fake Store URL', environment: { FAKE_STORE_BASE_URL: 'not-a-url' } },
    { name: 'too many retries', environment: { FAKE_STORE_MAX_RETRIES: '50' } },
  ])('fails fast with $name', ({ environment }) => {
    expect(() => loadConfig(environment)).toThrow(InvalidConfigurationError);
  });
});
