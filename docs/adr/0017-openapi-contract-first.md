# 17. Contract-first OpenAPI for the public API

- Status: Accepted
- Date: 2026-12-05

## Context

The public API (everything behind the gateway's `/api`) will be consumed by the Vue web app (Phase 6) and by anyone reviewing the project. It needs one precise, browsable description that does not drift from the code.

## Decision

- The contract is written by hand in **OpenAPI 3.1** (`services/api-gateway/openapi.yaml`): **contract first**. It is reviewed like code and describes the public paths, authentication, the Problem Details error format, rate-limit and correlation headers.
- The gateway owns it, because the gateway _is_ the public API. It serves the contract at `GET /openapi.json` and **Swagger UI** at `GET /docs`. The server URL is relative (`/`), so "Try it out" calls the same gateway that serves the page, locally or on AWS.
- **Redocly CLI** lints it in CI (`npm run openapi:lint`, `recommended` rules plus "every operation documents its 4xx responses"). Deliberate exceptions are listed, with a reason, in `.redocly.lint-ignore.yaml`.
- A **drift test** compares the contract with the gateway's routing table: every documented `/api` path must be routed, every routed prefix must be documented, and only routes the gateway protects may require a bearer token.

## Consequences

- One readable source for front-end work and API reviews; code generators can use `/openapi.json`.
- The drift test catches routing and security mismatches. Response shapes are not checked against the schemas yet; consumer-driven contract tests (for example Pact) or response validation in the services' tests would close that gap.
- Swagger UI needs a slightly relaxed Content-Security-Policy on `/docs` only (no `upgrade-insecure-requests`, because the demo may run without TLS).
