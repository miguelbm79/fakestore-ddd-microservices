import { describe, expect, it } from 'vitest';

import {
  InvalidConfigurationError,
  loadConfig,
} from '../../../../src/infrastructure/config/env.js';

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig({});

    expect(config.port).toBe(3003);
    expect(config.jwt).toEqual({
      issuer: 'fakestore-identity',
      audience: 'fakestore-api',
      accessTokenTtlSeconds: 900,
      privateKeyPem: null,
    });
    expect(config.fakeStore.baseUrl).toBe('https://fakestoreapi.com');
  });

  it('turns escaped newlines of the private key into real newlines', () => {
    const config = loadConfig({ JWT_PRIVATE_KEY: '-----BEGIN-----\\nabc\\n-----END-----' });

    expect(config.jwt.privateKeyPem).toBe('-----BEGIN-----\nabc\n-----END-----');
  });

  it('requires a private key in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_PRIVATE_KEY is required/);
    expect(loadConfig({ NODE_ENV: 'production', JWT_PRIVATE_KEY: 'pem' }).nodeEnv).toBe(
      'production',
    );
  });

  it.each([
    { JWT_ACCESS_TOKEN_TTL_SECONDS: '10' },
    { FAKE_STORE_BASE_URL: 'nope' },
    { JWT_ISSUER: '' },
  ])('fails fast with invalid values %o', (environment) => {
    expect(() => loadConfig(environment)).toThrow(InvalidConfigurationError);
  });
});
