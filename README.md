# Fake Store — DDD Microservices

A demo e-commerce platform built with **Node.js**, **TypeScript** and **Express**, applying **Domain-Driven Design**, **hexagonal architecture**, **clean code** and **microservices**. Product and user data come from the public [Fake Store API](https://fakestoreapi.com); a **Vue 3** web app consumes the system through an API gateway secured with **JWT**.

> Portfolio project by [Miguel Barrera](https://www.linkedin.com/in/miguel-barrera-472bb2217), Solutions Architect and Senior Full Stack Developer.

## Architecture

```mermaid
flowchart TB
    web["Web app<br/>Vue 3"] --> gateway["API gateway<br/>routing · JWT · rate limiting"]
    gateway --> identity["identity-service<br/>users · login"]
    gateway --> catalog["catalog-service<br/>products · categories"]
    gateway --> cart["cart-service<br/>Cart aggregate"]
    cart -- "validates products" --> catalog
    identity --> fakestore[("Fake Store API<br/>external, read-only")]
    catalog --> fakestore
    cart --> db[("PostgreSQL<br/>cart data")]
```

### Bounded contexts

| Service            | Responsibility                                                        | Data source                                     |
| ------------------ | --------------------------------------------------------------------- | ----------------------------------------------- |
| `catalog-service`  | Browse products and categories                                        | Fake Store API through an anti-corruption layer |
| `cart-service`     | Create carts, add and remove items, checkout. Enforces the cart rules | Own PostgreSQL database                         |
| `identity-service` | Login and user profile, issues JWTs                                   | Fake Store API                                  |
| `api-gateway`      | Single entry point: routing, authentication, rate limiting, CORS      | —                                               |
| `web`              | Vue 3 storefront                                                      | API gateway                                     |

Why carts have their own database: Fake Store does not persist write operations, so the cart service owns its data. See [ADR 0004](docs/adr/0004-fake-store-as-external-read-only-system.md).

### Inside each service

```text
src/
├── domain/          # Entities, value objects, aggregates, domain events, ports. No framework code.
├── application/     # Use cases that orchestrate the domain.
├── infrastructure/  # Adapters: HTTP clients, repositories, config, logging, server.
├── interfaces/      # Express routes, controllers, request validation, error mapping.
├── shared/          # Small building blocks owned by this service (e.g. error types).
└── main.ts          # Composition root: creates and wires all dependencies.
```

Dependencies point inwards: `interfaces` → `application` → `domain` ← `infrastructure`. See [ADR 0003](docs/adr/0003-hexagonal-architecture-per-service.md).

## Tech stack

- **Runtime:** Node.js (LTS), TypeScript in strict mode, ES modules
- **HTTP:** Express 5, Helmet, Zod for validation
- **Observability:** pino structured logs, request correlation with `x-request-id`, health endpoints
- **Errors:** RFC 9457 Problem Details
- **Quality:** Vitest, Supertest, ESLint (type-aware rules), Prettier, Husky, lint-staged, commitlint
- **Planned:** PostgreSQL, Docker and Docker Compose, GitHub Actions, SonarCloud, AWS, Vue 3

## Getting started

Requirements: Node.js 22.13 or newer (see `.nvmrc`) and npm.

```bash
npm install
npm run check          # format check, lint, typecheck and tests
```

Run the catalog service in watch mode:

```bash
cp services/catalog-service/.env.example services/catalog-service/.env
npm run dev -w @fakestore/catalog-service
curl http://localhost:3001/health/live
```

### Useful scripts

| Command                 | What it does                                  |
| ----------------------- | --------------------------------------------- |
| `npm run check`         | Format check, lint, typecheck and tests       |
| `npm test`              | Run all test suites                           |
| `npm run test:coverage` | Tests with coverage (80% minimum per service) |
| `npm run lint:fix`      | Fix lint issues                               |
| `npm run format`        | Format the codebase                           |
| `npm run build`         | Compile every workspace                       |

## Roadmap

- [x] **Phase 1 — Foundation:** monorepo, tooling, quality gates, ADRs, service skeleton
- [ ] **Phase 2 — Catalog service:** product domain, Fake Store anti-corruption layer, resilience, caching
- [ ] **Phase 3 — Cart service:** Cart aggregate and invariants, domain events, PostgreSQL persistence
- [ ] **Phase 4 — Identity and API gateway:** login, JWT, routing, rate limiting
- [ ] **Phase 5 — Containers and CI/CD:** Docker, Docker Compose, GitHub Actions, SonarCloud
- [ ] **Phase 6 — Web app:** Vue 3 storefront
- [ ] **Phase 7 — Cloud:** deployment to AWS

## Architecture decision records

| ADR                                                              | Decision                                     |
| ---------------------------------------------------------------- | -------------------------------------------- |
| [0001](docs/adr/0001-record-architecture-decisions.md)           | Record architecture decisions                |
| [0002](docs/adr/0002-monorepo-with-npm-workspaces.md)            | Monorepo with npm workspaces                 |
| [0003](docs/adr/0003-hexagonal-architecture-per-service.md)      | Hexagonal architecture and DDD layers        |
| [0004](docs/adr/0004-fake-store-as-external-read-only-system.md) | Fake Store as an external read-only system   |
| [0005](docs/adr/0005-no-shared-runtime-code-between-services.md) | No shared runtime code between services      |
| [0006](docs/adr/0006-problem-details-for-http-errors.md)         | Problem Details (RFC 9457) for HTTP errors   |
| [0007](docs/adr/0007-conventional-commits.md)                    | Conventional Commits enforced with Git hooks |

## License

[MIT](LICENSE)
