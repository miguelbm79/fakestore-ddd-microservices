import { z } from 'zod';

export const SERVICE_NAME = 'catalog-service';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const NODE_ENVIRONMENTS = ['development', 'test', 'production'] as const;
const MAX_PORT = 65_535;
const MS_PER_SECOND = 1_000;
const ONE_DAY_IN_SECONDS = 86_400;

export type LogLevel = (typeof LOG_LEVELS)[number];
export type NodeEnvironment = (typeof NODE_ENVIRONMENTS)[number];

const integer = (min: number, max: number, fallback: number): z.ZodDefault<z.ZodCoercedNumber> =>
  z.coerce.number().int().min(min).max(max).default(fallback);

const environmentSchema = z.object({
  NODE_ENV: z.enum(NODE_ENVIRONMENTS).default('development'),
  PORT: integer(1, MAX_PORT, 3001),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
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

export interface AppConfig {
  readonly serviceName: string;
  readonly nodeEnv: NodeEnvironment;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly fakeStore: {
    readonly baseUrl: string;
    readonly timeoutMs: number;
    readonly maxRetries: number;
    readonly retryBaseDelayMs: number;
    readonly circuitBreaker: {
      readonly failureThreshold: number;
      readonly resetTimeoutMs: number;
    };
  };
  readonly cache: {
    readonly ttlMs: number;
    readonly maxEntries: number;
  };
}

export class InvalidConfigurationError extends Error {
  constructor(details: string) {
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'InvalidConfigurationError';
  }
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

function deepFreeze<T extends object>(value: T): Readonly<T> {
  for (const nested of Object.values(value)) {
    if (typeof nested === 'object' && nested !== null) {
      deepFreeze(nested as object);
    }
  }
  return Object.freeze(value);
}

/**
 * Reads and validates environment variables once, at startup (fail fast).
 * The rest of the code receives a typed, immutable config object instead of reading process.env.
 */
export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = environmentSchema.safeParse(environment);

  if (!parsed.success) {
    throw new InvalidConfigurationError(z.prettifyError(parsed.error));
  }
  return deepFreeze(toAppConfig(parsed.data));
}
