import { describe, expect, it, vi } from 'vitest';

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
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(
      /JWT_PRIVATE_KEY or JWT_PRIVATE_KEY_FILE is required/,
    );
    expect(loadConfig({ NODE_ENV: 'production', JWT_PRIVATE_KEY: 'pem' }).nodeEnv).toBe(
      'production',
    );
  });

  describe('JWT_PRIVATE_KEY_FILE (Docker secrets)', () => {
    const PEM = '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----';

    it('reads the key from the file and trims the trailing newline', () => {
      const readFile = vi.fn().mockReturnValue(`${PEM}\n`);

      const config = loadConfig(
        { NODE_ENV: 'production', JWT_PRIVATE_KEY_FILE: '/run/secrets/jwt_private_key' },
        readFile,
      );

      expect(readFile).toHaveBeenCalledWith('/run/secrets/jwt_private_key');
      expect(config.jwt.privateKeyPem).toBe(PEM);
    });

    it('fails fast when the file cannot be read', () => {
      const readFile = (): string => {
        throw new Error('ENOENT: no such file or directory');
      };

      expect(() => loadConfig({ JWT_PRIVATE_KEY_FILE: '/missing.pem' }, readFile)).toThrow(
        InvalidConfigurationError,
      );
    });

    it('rejects ambiguous configuration with both variables set', () => {
      expect(() =>
        loadConfig({ JWT_PRIVATE_KEY: 'pem', JWT_PRIVATE_KEY_FILE: '/run/secrets/key' }),
      ).toThrow(/not both/);
    });
  });

  it.each([
    { JWT_ACCESS_TOKEN_TTL_SECONDS: '10' },
    { FAKE_STORE_BASE_URL: 'nope' },
    { JWT_ISSUER: '' },
  ])('fails fast with invalid values %o', (environment) => {
    expect(() => loadConfig(environment)).toThrow(InvalidConfigurationError);
  });
});
