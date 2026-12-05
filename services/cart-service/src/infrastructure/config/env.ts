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

export const SERVICE_NAME = 'cart-service';

const environmentSchema = z.object({
  ...baseEnvironmentShape(3002),
  // Required on purpose: no credentials are hard-coded in the source.
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_MAX: integer(1, 100, 10),
  DATABASE_MIGRATE_ON_START: z.stringbool().default(true),
  CATALOG_SERVICE_URL: z.url().default('http://localhost:3001'),
  CATALOG_TIMEOUT_MS: integer(100, 30_000, 2_000),
  CATALOG_MAX_RETRIES: integer(0, 5, 1),
  CATALOG_RETRY_BASE_DELAY_MS: integer(0, 5_000, 100),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: integer(1, 100, 5),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: integer(1_000, 300_000, 30_000),
});

type Environment = z.output<typeof environmentSchema>;

export interface AppConfig extends BaseConfig {
  readonly database: {
    readonly url: string;
    readonly poolMax: number;
    readonly migrateOnStart: boolean;
  };
  readonly catalog: HttpDependencyConfig;
}

function toAppConfig(env: Environment): AppConfig {
  return {
    serviceName: SERVICE_NAME,
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    database: {
      url: env.DATABASE_URL,
      poolMax: env.DATABASE_POOL_MAX,
      migrateOnStart: env.DATABASE_MIGRATE_ON_START,
    },
    catalog: {
      baseUrl: env.CATALOG_SERVICE_URL,
      timeoutMs: env.CATALOG_TIMEOUT_MS,
      maxRetries: env.CATALOG_MAX_RETRIES,
      retryBaseDelayMs: env.CATALOG_RETRY_BASE_DELAY_MS,
      circuitBreaker: {
        failureThreshold: env.CIRCUIT_BREAKER_FAILURE_THRESHOLD,
        resetTimeoutMs: env.CIRCUIT_BREAKER_RESET_TIMEOUT_MS,
      },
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
