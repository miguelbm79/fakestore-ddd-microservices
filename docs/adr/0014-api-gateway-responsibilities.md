# 14. API gateway responsibilities

- Status: Accepted
- Date: 2026-12-05

## Context

Clients (the Vue web app) should not know where each service runs, and cross-cutting concerns such as authentication, CORS and rate limiting should not be repeated in every service.

## Decision

A small Express **API gateway** is the only public entry point. It has **no business logic**; its responsibilities, in request order:

1. **Security headers** (Helmet) and **CORS** for the configured web origins only.
2. **Correlation id:** accept or create `x-request-id`, log it and forward it.
3. **Identity hardening:** delete any `x-customer-id` sent by clients, on every route.
4. **Rate limiting** per client IP: a global limit, and a stricter limit on `POST /api/auth/login` that counts **only failed attempts** (brute-force protection without blocking legitimate users).
5. **Authentication** on protected routes: verify the Bearer JWT (ADR 0013), set `x-customer-id` from the token's `sub` and drop the `Authorization` header (services do not need the token).
6. **Routing** by path prefix, removing `/api`:

| Public path                            | Service  | Auth |
| -------------------------------------- | -------- | ---- |
| `/api/auth/*`                          | identity | no   |
| `/api/users/*`                         | identity | yes  |
| `/api/products/*`, `/api/categories/*` | catalog  | no   |
| `/api/cart/*`                          | cart     | yes  |

7. **Failure translation:** a service that is down answers `502`, a service that is too slow answers `504`, both as Problem Details.
8. **Health:** `/health/live` and `/health/ready` for the gateway itself; `/health/services` reports each service.

The gateway does not parse request bodies: they are streamed to the services unchanged.

## Alternatives considered

- **Managed gateways** (AWS API Gateway, Kong, NGINX): production-grade. A code gateway keeps the demo self-contained and shows the concepts explicitly. It could be replaced later without changing the services.
- **Backend for Frontend (BFF):** useful when the web app needs aggregated responses; not needed yet.

## Consequences

- Services trust `x-customer-id` only because the gateway controls it; they must not be reachable from outside the private network.
- Rate limits are kept in memory per gateway instance; several instances would need a shared store (e.g. Redis).
