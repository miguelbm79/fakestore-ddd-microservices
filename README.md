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
- **Resilience:** timeouts, retries with exponential backoff and jitter, circuit breaker, TTL cache with request coalescing
- **Quality:** Vitest, Supertest, Mock Service Worker, ESLint (type-aware rules), Prettier, Husky, lint-staged, commitlint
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
curl http://localhost:3001/products?limit=3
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

## Catalog service API

Base URL: `http://localhost:3001`

| Method | Path                             | Query           | Description                                |
| ------ | -------------------------------- | --------------- | ------------------------------------------ |
| GET    | `/products`                      | `limit`, `sort` | List products                              |
| GET    | `/products/:id`                  | —               | Get one product (404 if it does not exist) |
| GET    | `/categories`                    | —               | List categories                            |
| GET    | `/categories/:category/products` | `limit`, `sort` | Products of a category (404 if unknown)    |
| GET    | `/health/live`, `/health/ready`  | —               | Liveness and readiness probes              |

`limit` is an integer from 1 to 100; `sort` is `asc` or `desc` (by id). Lists are returned as `{ "data": [...], "meta": { "count": n } }`.

```bash
curl "http://localhost:3001/categories/men's%20clothing/products?limit=2"
```

```json
{
  "data": [
    {
      "id": 1,
      "title": "Fjallraven - Foldsack No. 1 Backpack, Fits 15 Laptops",
      "description": "Your perfect pack for everyday use and walks in the forest...",
      "price": { "amount": 109.95, "amountInCents": 10995, "currency": "USD" },
      "category": "men's clothing",
      "image": "https://fakestoreapi.com/img/81fPKd-2AYL._AC_SL1500_t.png",
      "rating": { "rate": 3.9, "count": 120 }
    }
  ],
  "meta": { "count": 1 }
}
```

| Status | When                                                                       |
| ------ | -------------------------------------------------------------------------- |
| 400    | Invalid `limit`, `sort`, id or category                                    |
| 404    | Unknown product or category                                                |
| 502    | Fake Store failed or returned data we cannot understand                    |
| 503    | Fake Store is considered down (circuit open); see the `Retry-After` header |

### Configuration

All settings come from environment variables and are validated at startup (see [`.env.example`](services/catalog-service/.env.example)).

| Variable                            | Default                    | Description                                |
| ----------------------------------- | -------------------------- | ------------------------------------------ |
| `PORT`                              | `3001`                     | HTTP port                                  |
| `LOG_LEVEL`                         | `info`                     | pino log level                             |
| `FAKE_STORE_BASE_URL`               | `https://fakestoreapi.com` | Fake Store API base URL                    |
| `FAKE_STORE_TIMEOUT_MS`             | `3000`                     | Timeout per attempt                        |
| `FAKE_STORE_MAX_RETRIES`            | `2`                        | Retries for transient failures             |
| `FAKE_STORE_RETRY_BASE_DELAY_MS`    | `200`                      | Base delay for exponential backoff         |
| `CIRCUIT_BREAKER_FAILURE_THRESHOLD` | `5`                        | Consecutive failures that open the circuit |
| `CIRCUIT_BREAKER_RESET_TIMEOUT_MS`  | `30000`                    | Time the circuit stays open                |
| `CATALOG_CACHE_TTL_SECONDS`         | `300`                      | Cache lifetime (`0` disables the cache)    |
| `CATALOG_CACHE_MAX_ENTRIES`         | `500`                      | Maximum cached entries                     |

### How a request flows

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Express route
    participant U as Use case
    participant Cache as Cached repository
    participant ACL as Fake Store adapter (ACL)
    participant FS as Fake Store API
    C->>R: GET /products/1
    R->>R: Validate params (Zod)
    R->>U: execute({ id: 1 })
    U->>Cache: findById(ProductId 1)
    alt cached
        Cache-->>U: Product
    else not cached
        Cache->>ACL: findById(ProductId 1)
        ACL->>FS: GET /products/1 (timeout, retry, circuit breaker)
        FS-->>ACL: JSON
        ACL->>ACL: Validate contract and translate to domain Product
        ACL-->>Cache: Product
        Cache-->>U: Product
    end
    U-->>R: ProductDto
    R-->>C: 200 { data }
```

## Roadmap

- [x] **Phase 1 — Foundation:** monorepo, tooling, quality gates, ADRs, service skeleton
- [x] **Phase 2 — Catalog service:** product domain, Fake Store anti-corruption layer, resilience, caching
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
| [0008](docs/adr/0008-resilience-for-external-calls.md)           | Resilience policies for calls to Fake Store  |
| [0009](docs/adr/0009-money-in-minor-units.md)                    | Represent money as integer minor units       |

## License

[MIT](LICENSE)
