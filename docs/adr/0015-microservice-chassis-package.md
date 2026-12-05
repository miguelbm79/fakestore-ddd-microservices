# 15. Microservice chassis package for cross-cutting code

- Status: Accepted
- Date: 2026-12-05
- Supersedes: [ADR 0005](0005-no-shared-runtime-code-between-services.md)

## Context

ADR 0005 accepted copying small building blocks between services. With four services the copies were no longer small: the first SonarQube Cloud analysis reported **24.7 % duplicated lines**. Every copy was technical code (error handling, Problem Details, request logging and correlation ids, configuration helpers, retry, circuit breaker, graceful shutdown), and every copy was **identical**. A bug fixed in one copy had to be fixed by hand in three others.

ADR 0005 named the condition to revisit it: shared code that is large and stable.

## Decision

Extract the cross-cutting code into one workspace package, **`@fakestore/service-kit`** (`packages/service-kit`). This is the **Microservice Chassis** pattern.

Rules that keep it from becoming a distributed monolith:

1. **No domain code.** The kit knows nothing about products, carts or users. Each bounded context keeps its own model, even when two of them look alike: the catalog and the cart have separate `Money` value objects (ADR 0009).
2. **Small, explicit entry points** (subpath exports): `config`, `errors`, `http`, `logging`, `resilience`, `server`. A service imports only what it uses.
3. **Tested on its own** with the same 80 % coverage gate as the services.
4. **Backwards-compatible changes only** while services live in this monorepo. If a service moves to its own repository, the kit is published to a registry and that service pins a version.

Development experience: the kit's `package.json` has a custom export condition, `@fakestore/source`, that points to the TypeScript source. TypeScript, `tsx` (dev servers) and Vitest use it, so changes to the kit take effect at once, with no build step. Production builds ignore it and use the compiled `dist`.

## Consequences

- Duplication dropped from 21.8 % to 0 % (measured with jscpd) and each fix is made once.
- A change to the kit affects every service, so it must keep its tests green and its API stable.
- The services still own their HTTP routes, use cases, configuration schemas and composition roots.
- Docker images must include the kit: the Dockerfile builds it before the service.
