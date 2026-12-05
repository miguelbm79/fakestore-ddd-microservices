import { describe, expect, it } from 'vitest';

import { InvalidConfigurationError, loadConfig } from '../../src/config/env.js';

describe('loadConfig', () => {
  it('applies defaults for local development', () => {
    const config = loadConfig({});

    expect(config.port).toBe(3000);
    expect(config.services).toEqual({
      catalog: 'http://localhost:3001',
      cart: 'http://localhost:3002',
      identity: 'http://localhost:3003',
    });
    expect(config.corsAllowedOrigins).toEqual(['http://localhost:5173']);
    expect(config.rateLimit).toEqual({
      windowMs: 60_000,
      maxRequests: 300,
      loginWindowMs: 900_000,
      loginMaxFailures: 10,
    });
  });

  it('parses a comma-separated list of allowed origins', () => {
    const config = loadConfig({
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173, https://shop.example.com',
    });

    expect(config.corsAllowedOrigins).toEqual([
      'http://localhost:5173',
      'https://shop.example.com',
    ]);
  });

  it.each([
    { CORS_ALLOWED_ORIGINS: 'not-a-url' },
    { CART_SERVICE_URL: 'cart' },
    { RATE_LIMIT_MAX_REQUESTS: '0' },
    { TRUST_PROXY_HOPS: '9' },
  ])('fails fast with invalid values %o', (environment) => {
    expect(() => loadConfig(environment)).toThrow(InvalidConfigurationError);
  });
});
