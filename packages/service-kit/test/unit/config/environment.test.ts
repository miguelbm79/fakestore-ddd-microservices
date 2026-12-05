import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  InvalidConfigurationError,
  baseEnvironmentShape,
  deepFreeze,
  integer,
  parseEnvironment,
} from '../../../src/config/environment.js';

const schema = z.object({ ...baseEnvironmentShape(4000), RETRIES: integer(0, 5, 2) });

describe('parseEnvironment', () => {
  it('applies the shared defaults', () => {
    expect(parseEnvironment(schema, {})).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      LOG_LEVEL: 'info',
      RETRIES: 2,
    });
  });

  it('coerces strings from the environment into numbers', () => {
    const env = parseEnvironment(schema, { NODE_ENV: 'production', PORT: '8080', RETRIES: '0' });

    expect(env).toMatchObject({ NODE_ENV: 'production', PORT: 8080, RETRIES: 0 });
  });

  it.each([
    { name: 'a non numeric port', environment: { PORT: 'abc' } },
    { name: 'a port out of range', environment: { PORT: '70000' } },
    { name: 'a decimal number', environment: { RETRIES: '1.5' } },
    { name: 'a value over the maximum', environment: { RETRIES: '9' } },
    { name: 'an unknown log level', environment: { LOG_LEVEL: 'verbose' } },
    { name: 'an unknown environment', environment: { NODE_ENV: 'staging' } },
  ])('fails fast with $name', ({ environment }) => {
    expect(() => parseEnvironment(schema, environment)).toThrow(InvalidConfigurationError);
  });

  it('reports every invalid variable in one readable message', () => {
    expect(() => parseEnvironment(schema, { PORT: 'abc', LOG_LEVEL: 'verbose' })).toThrow(
      /PORT[\s\S]*LOG_LEVEL/,
    );
  });
});

describe('deepFreeze', () => {
  it('freezes nested objects too', () => {
    const config = deepFreeze({ database: { pool: { max: 10 } } });

    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.database)).toBe(true);
    expect(Object.isFrozen(config.database.pool)).toBe(true);
  });
});
