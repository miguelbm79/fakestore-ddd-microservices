# 2. Monorepo with npm workspaces

- Status: Accepted
- Date: 2026-12-04

## Context

The system has several deployable units (catalog, cart, identity, API gateway and a Vue 3 web app). They can live in one repository per unit (polyrepo) or in a single repository (monorepo).

## Decision

We use a single repository managed with **npm workspaces**:

- `services/*` holds the backend microservices.
- `apps/*` holds the frontend.
- Tooling (TypeScript base config, ESLint, Prettier, commit rules) is defined once at the root.

Each service keeps its own `package.json`, dependencies, tests and Dockerfile, so it can still be built and deployed independently.

## Alternatives considered

- **Polyrepo:** strongest isolation, but duplicates tooling and makes cross-service changes and local setup harder.
- **Nx / Turborepo:** powerful caching and task graphs, but extra tooling the project size does not need yet.

## Consequences

- One clone and one command to run the whole system locally.
- Consistent code style and quality gates across services.
- Services must not import each other's source code; they communicate only over HTTP (see ADR 0005).
