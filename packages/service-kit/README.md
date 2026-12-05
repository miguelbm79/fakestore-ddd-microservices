# @fakestore/service-kit

Microservice chassis: the technical building blocks every service shares ([ADR 0015](../../docs/adr/0015-microservice-chassis-package.md)). It contains **no domain code**.

| Entry point                         | What it provides                                                                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@fakestore/service-kit/config`     | `baseEnvironmentShape`, `integer`, `parseEnvironment` (fail-fast validation with Zod), `deepFreeze`, shared config types                                                                           |
| `@fakestore/service-kit/errors`     | `AppError` and the expected errors (`NotFoundError`, `ValidationError`, `UnauthorizedError`, `UpstreamServiceError`, `UpstreamUnavailableError`) with stable codes                                 |
| `@fakestore/service-kit/http`       | RFC 9457 Problem Details, error handler, 404 handler, request logger with `x-request-id`, request context (`AsyncLocalStorage`), `parseOrThrow`, health router, `x-customer-id` reader, URL helper |
| `@fakestore/service-kit/logging`    | `createLogger` (pino: JSON in production, pretty in development, credentials redacted)                                                                                                             |
| `@fakestore/service-kit/resilience` | `withRetry` (exponential backoff with full jitter) and `CircuitBreaker`                                                                                                                            |
| `@fakestore/service-kit/server`     | `startHttpServer`, graceful shutdown on `SIGTERM`/`SIGINT`, process-level error handlers                                                                                                           |

## How services consume it

Services declare it as a workspace dependency. The custom export condition `@fakestore/source` maps each entry point to its TypeScript source, and TypeScript, `tsx` and Vitest are configured to use it, so there is no build step during development. Production builds (`npm run build`) compile the kit first and the services run against its `dist`.
