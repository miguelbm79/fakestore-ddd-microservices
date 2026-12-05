import {
  baseEnvironmentShape,
  deepFreeze,
  integer,
  parseEnvironment,
  type BaseConfig,
  type HttpDependencyConfig,
} from '@fakestore/service-kit/config';
import { z } from 'zod';

export { InvalidConfigurationError } from '@fakestore/service-kit/config';

export const SERVICE_NAME = 'catalog-service';

const MS_PER_SECOND = 1_000;
const ONE_DAY_IN_SECONDS = 86_400;

const environmentSchema = z.object({
  ...baseEnvironmentShape(3001),
  FAKE_STORE_BASE_URL: z.url().default('https://fakestoreapi.com'),
  FAKE_STORE_TIMEOUT_MS: integer(100, 30_000, 3_000),
  FAKE_STORE_MAX_RETRIES: integer(0, 5, 2),
  FAKE_STORE_RETRY_BASE_DELAY_MS: integer(0, 5_000, 200),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: integer(1, 100, 5),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: integer(1_000, 300_000, 30_000),
  CATALOG_CACHE_TTL_SECONDS: integer(0, ONE_DAY_IN_SECONDS, 300),
  CATALOG_CACHE_MAX_ENTRIES: integer(1, 10_000, 500),
});

type Environment = z.output<typeof environmentSchema>;

export interface AppConfig extends BaseConfig {
  readonly fakeStore: HttpDependencyConfig;
  readonly cache: {
    readonly ttlMs: number;
    readonly maxEntries: number;
  };
}

function toAppConfig(env: Environment): AppConfig {
  return {
    serviceName: SERVICE_NAME,
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    fakeStore: {
      baseUrl: env.FAKE_STORE_BASE_URL,
      timeoutMs: env.FAKE_STORE_TIMEOUT_MS,
      maxRetries: env.FAKE_STORE_MAX_RETRIES,
      retryBaseDelayMs: env.FAKE_STORE_RETRY_BASE_DELAY_MS,
      circuitBreaker: {
        failureThreshold: env.CIRCUIT_BREAKER_FAILURE_THRESHOLD,
        resetTimeoutMs: env.CIRCUIT_BREAKER_RESET_TIMEOUT_MS,
      },
    },
    cache: {
      ttlMs: env.CATALOG_CACHE_TTL_SECONDS * MS_PER_SECOND,
      maxEntries: env.CATALOG_CACHE_MAX_ENTRIES,
    },
  };
}

/**
 * Reads and validates environment variables once, at startup (fail fast).
 * The rest of the code receives a typed, immutable config object instead of reading process.env.
 */
export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  return deepFreeze(toAppConfig(parseEnvironment(environmentSchema, environment)));
}
