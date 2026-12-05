import { z } from 'zod';

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export const NODE_ENVIRONMENTS = ['development', 'test', 'production'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];
export type NodeEnvironment = (typeof NODE_ENVIRONMENTS)[number];

const MAX_PORT = 65_535;

/** Settings every service has. */
export interface BaseConfig {
  readonly serviceName: string;
  readonly nodeEnv: NodeEnvironment;
  readonly port: number;
  readonly logLevel: LogLevel;
}

/** How a service talks to another HTTP system: where it is and how to protect the calls. */
export interface HttpDependencyConfig {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly retryBaseDelayMs: number;
  readonly circuitBreaker: {
    readonly failureThreshold: number;
    readonly resetTimeoutMs: number;
  };
}

export class InvalidConfigurationError extends Error {
  constructor(details: string) {
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'InvalidConfigurationError';
  }
}

/** An integer environment variable with bounds and a default, e.g. `integer(1, 100, 10)`. */
export const integer = (
  min: number,
  max: number,
  fallback: number,
): z.ZodDefault<z.ZodCoercedNumber> => z.coerce.number().int().min(min).max(max).default(fallback);

/** Variables shared by every service. Spread it into the service's own schema. */
export function baseEnvironmentShape(defaultPort: number): {
  NODE_ENV: z.ZodDefault<z.ZodEnum<{ [K in NodeEnvironment]: K }>>;
  PORT: z.ZodDefault<z.ZodCoercedNumber>;
  LOG_LEVEL: z.ZodDefault<z.ZodEnum<{ [K in LogLevel]: K }>>;
} {
  return {
    NODE_ENV: z.enum(NODE_ENVIRONMENTS).default('development'),
    PORT: integer(1, MAX_PORT, defaultPort),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  };
}

export function deepFreeze<T extends object>(value: T): Readonly<T> {
  for (const nested of Object.values(value)) {
    if (typeof nested === 'object' && nested !== null) {
      deepFreeze(nested as object);
    }
  }
  return Object.freeze(value);
}

/**
 * Validates environment variables once, at startup (fail fast). Every problem is reported
 * at once in a readable list, instead of failing later on the first bad value.
 */
export function parseEnvironment<Schema extends z.ZodType>(
  schema: Schema,
  environment: NodeJS.ProcessEnv,
): z.output<Schema> {
  const parsed = schema.safeParse(environment);

  if (!parsed.success) {
    throw new InvalidConfigurationError(z.prettifyError(parsed.error));
  }
  return parsed.data;
}
