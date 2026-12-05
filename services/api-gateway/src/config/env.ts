import {
  baseEnvironmentShape,
  deepFreeze,
  integer,
  parseEnvironment,
  type BaseConfig,
} from '@fakestore/service-kit/config';
import { z } from 'zod';

export { InvalidConfigurationError } from '@fakestore/service-kit/config';

export const SERVICE_NAME = 'api-gateway';

const ONE_HOUR_MS = 3_600_000;

/** "http://a.com, http://b.com" -> ["http://a.com", "http://b.com"], each validated as a URL. */
const originList = z
  .string()
  .default('http://localhost:5173')
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()));

const environmentSchema = z.object({
  ...baseEnvironmentShape(3000),
  CATALOG_SERVICE_URL: z.url().default('http://localhost:3001'),
  CART_SERVICE_URL: z.url().default('http://localhost:3002'),
  IDENTITY_SERVICE_URL: z.url().default('http://localhost:3003'),
  JWT_JWKS_URL: z.url().default('http://localhost:3003/.well-known/jwks.json'),
  JWT_ISSUER: z.string().min(1).default('fakestore-identity'),
  JWT_AUDIENCE: z.string().min(1).default('fakestore-api'),
  CORS_ALLOWED_ORIGINS: originList,
  RATE_LIMIT_WINDOW_MS: integer(1_000, ONE_HOUR_MS, 60_000),
  RATE_LIMIT_MAX_REQUESTS: integer(1, 100_000, 300),
  LOGIN_RATE_LIMIT_WINDOW_MS: integer(1_000, ONE_HOUR_MS, 900_000),
  LOGIN_RATE_LIMIT_MAX_FAILURES: integer(1, 1_000, 10),
  PROXY_TIMEOUT_MS: integer(100, 60_000, 10_000),
  HEALTH_CHECK_TIMEOUT_MS: integer(100, 10_000, 1_500),
  /** Number of reverse proxies in front of the gateway (e.g. 1 behind an AWS load balancer). */
  TRUST_PROXY_HOPS: integer(0, 5, 0),
});

type Environment = z.output<typeof environmentSchema>;

export interface ServiceUrls {
  readonly catalog: string;
  readonly cart: string;
  readonly identity: string;
}

export interface GatewayConfig extends BaseConfig {
  readonly services: ServiceUrls;
  readonly jwt: { readonly jwksUrl: string; readonly issuer: string; readonly audience: string };
  readonly corsAllowedOrigins: readonly string[];
  readonly rateLimit: {
    readonly windowMs: number;
    readonly maxRequests: number;
    readonly loginWindowMs: number;
    readonly loginMaxFailures: number;
  };
  readonly proxyTimeoutMs: number;
  readonly healthCheckTimeoutMs: number;
  readonly trustProxyHops: number;
}

function toGatewayConfig(env: Environment): GatewayConfig {
  return {
    serviceName: SERVICE_NAME,
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    services: {
      catalog: env.CATALOG_SERVICE_URL,
      cart: env.CART_SERVICE_URL,
      identity: env.IDENTITY_SERVICE_URL,
    },
    jwt: { jwksUrl: env.JWT_JWKS_URL, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
    corsAllowedOrigins: env.CORS_ALLOWED_ORIGINS,
    rateLimit: {
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      maxRequests: env.RATE_LIMIT_MAX_REQUESTS,
      loginWindowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
      loginMaxFailures: env.LOGIN_RATE_LIMIT_MAX_FAILURES,
    },
    proxyTimeoutMs: env.PROXY_TIMEOUT_MS,
    healthCheckTimeoutMs: env.HEALTH_CHECK_TIMEOUT_MS,
    trustProxyHops: env.TRUST_PROXY_HOPS,
  };
}

/** Reads and validates environment variables once, at startup (fail fast). */
export function loadConfig(environment: NodeJS.ProcessEnv = process.env): GatewayConfig {
  return deepFreeze(toGatewayConfig(parseEnvironment(environmentSchema, environment)));
}
