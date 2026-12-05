import { readFileSync } from 'node:fs';

import {
  InvalidConfigurationError,
  baseEnvironmentShape,
  deepFreeze,
  integer,
  parseEnvironment,
  type BaseConfig,
  type HttpDependencyConfig,
} from '@fakestore/service-kit/config';
import { z } from 'zod';

export { InvalidConfigurationError } from '@fakestore/service-kit/config';

export const SERVICE_NAME = 'identity-service';

const ONE_DAY_IN_SECONDS = 86_400;

const environmentSchema = z
  .object({
    ...baseEnvironmentShape(3003),
    FAKE_STORE_BASE_URL: z.url().default('https://fakestoreapi.com'),
    FAKE_STORE_TIMEOUT_MS: integer(100, 30_000, 3_000),
    FAKE_STORE_MAX_RETRIES: integer(0, 5, 1),
    FAKE_STORE_RETRY_BASE_DELAY_MS: integer(0, 5_000, 200),
    CIRCUIT_BREAKER_FAILURE_THRESHOLD: integer(1, 100, 5),
    CIRCUIT_BREAKER_RESET_TIMEOUT_MS: integer(1_000, 300_000, 30_000),
    JWT_ISSUER: z.string().min(1).default('fakestore-identity'),
    JWT_AUDIENCE: z.string().min(1).default('fakestore-api'),
    JWT_ACCESS_TOKEN_TTL_SECONDS: integer(60, ONE_DAY_IN_SECONDS, 900),
    /** PKCS#8 PEM. "\n" sequences are accepted so the key fits in one env line. */
    JWT_PRIVATE_KEY: z.string().min(1).optional(),
    /** Path to a PEM file, e.g. a Docker secret mounted at /run/secrets/jwt_private_key. */
    JWT_PRIVATE_KEY_FILE: z.string().min(1).optional(),
  })
  .refine((env) => !(env.JWT_PRIVATE_KEY && env.JWT_PRIVATE_KEY_FILE), {
    error: 'Set either JWT_PRIVATE_KEY or JWT_PRIVATE_KEY_FILE, not both.',
    path: ['JWT_PRIVATE_KEY_FILE'],
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' || Boolean(env.JWT_PRIVATE_KEY ?? env.JWT_PRIVATE_KEY_FILE),
    {
      error: 'JWT_PRIVATE_KEY or JWT_PRIVATE_KEY_FILE is required in production.',
      path: ['JWT_PRIVATE_KEY'],
    },
  );

type Environment = z.output<typeof environmentSchema>;

/** Reads a secret file; injectable so tests do not touch the file system. */
export type SecretFileReader = (path: string) => string;

const readSecretFile: SecretFileReader = (path) => readFileSync(path, 'utf8');

export interface AppConfig extends BaseConfig {
  readonly fakeStore: HttpDependencyConfig;
  readonly jwt: {
    readonly issuer: string;
    readonly audience: string;
    readonly accessTokenTtlSeconds: number;
    readonly privateKeyPem: string | null;
  };
}

function resolvePrivateKeyPem(env: Environment, readFile: SecretFileReader): string | null {
  if (env.JWT_PRIVATE_KEY_FILE) {
    try {
      return readFile(env.JWT_PRIVATE_KEY_FILE).trim();
    } catch (error) {
      throw new InvalidConfigurationError(
        `JWT_PRIVATE_KEY_FILE could not be read (${env.JWT_PRIVATE_KEY_FILE}): ${String(error)}`,
      );
    }
  }
  return env.JWT_PRIVATE_KEY?.replaceAll(String.raw`\n`, '\n') ?? null;
}

function toAppConfig(env: Environment, readFile: SecretFileReader): AppConfig {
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
    jwt: {
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      accessTokenTtlSeconds: env.JWT_ACCESS_TOKEN_TTL_SECONDS,
      privateKeyPem: resolvePrivateKeyPem(env, readFile),
    },
  };
}

/** Reads and validates environment variables once, at startup (fail fast). */
export function loadConfig(
  environment: NodeJS.ProcessEnv = process.env,
  readFile: SecretFileReader = readSecretFile,
): AppConfig {
  return deepFreeze(toAppConfig(parseEnvironment(environmentSchema, environment), readFile));
}
