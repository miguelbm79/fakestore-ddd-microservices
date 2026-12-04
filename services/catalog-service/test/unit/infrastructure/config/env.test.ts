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
    });
  });

  it('parses provided variables', () => {
    const config = loadConfig({ NODE_ENV: 'production', PORT: '8080', LOG_LEVEL: 'warn' });

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(8080);
    expect(config.logLevel).toBe('warn');
  });

  it('returns an immutable object', () => {
    const config = loadConfig({});

    expect(Object.isFrozen(config)).toBe(true);
  });

  it.each([
    { name: 'a non numeric port', environment: { PORT: 'abc' } },
    { name: 'a port out of range', environment: { PORT: '70000' } },
    { name: 'an unknown log level', environment: { LOG_LEVEL: 'verbose' } },
    { name: 'an unknown environment', environment: { NODE_ENV: 'staging' } },
  ])('fails fast with $name', ({ environment }) => {
    expect(() => loadConfig(environment)).toThrow(InvalidConfigurationError);
  });
});
