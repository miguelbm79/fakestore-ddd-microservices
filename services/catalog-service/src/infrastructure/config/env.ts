import { z } from 'zod';

export const SERVICE_NAME = 'catalog-service';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const NODE_ENVIRONMENTS = ['development', 'test', 'production'] as const;
const DEFAULT_PORT = 3001;
const MAX_PORT = 65_535;

export type LogLevel = (typeof LOG_LEVELS)[number];
export type NodeEnvironment = (typeof NODE_ENVIRONMENTS)[number];

const environmentSchema = z.object({
  NODE_ENV: z.enum(NODE_ENVIRONMENTS).default('development'),
  PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(DEFAULT_PORT),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

export interface AppConfig {
  readonly serviceName: string;
  readonly nodeEnv: NodeEnvironment;
  readonly port: number;
  readonly logLevel: LogLevel;
}

export class InvalidConfigurationError extends Error {
  constructor(details: string) {
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'InvalidConfigurationError';
  }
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

  return Object.freeze({
    serviceName: SERVICE_NAME,
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    logLevel: parsed.data.LOG_LEVEL,
  });
}
