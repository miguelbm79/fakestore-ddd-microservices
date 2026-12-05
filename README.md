# Fake Store — DDD Microservices

[![CI](https://github.com/miguelbm79/fakestore-ddd-microservices/actions/workflows/ci.yml/badge.svg)](https://github.com/miguelbm79/fakestore-ddd-microservices/actions/workflows/ci.yml)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=miguelbm79_fakestore-ddd-microservices&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=miguelbm79_fakestore-ddd-microservices)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=miguelbm79_fakestore-ddd-microservices&metric=coverage)](https://sonarcloud.io/summary/new_code?id=miguelbm79_fakestore-ddd-microservices)
[![Duplicated Lines (%)](https://sonarcloud.io/api/project_badges/measure?project=miguelbm79_fakestore-ddd-microservices&metric=duplicated_lines_density)](https://sonarcloud.io/summary/new_code?id=miguelbm79_fakestore-ddd-microservices)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A demo e-commerce platform built with **Node.js**, **TypeScript** and **Express**, applying **Domain-Driven Design**, **hexagonal architecture**, **clean code** and **microservices**. Product and user data come from the public [Fake Store API](https://fakestoreapi.com); a **Vue 3** web app consumes the system through an API gateway secured with **JWT**.

> Portfolio project by [Miguel Barrera](https://www.linkedin.com/in/miguel-barrera-472bb2217), Solutions Architect and Senior Full Stack Developer.

## Architecture

```mermaid
flowchart TB
    browser(["Browser"]) --> web["web<br/>Vue 3 app on nginx"]
    web -- "/api (same origin)" --> gateway["API gateway<br/>routing · JWT · rate limiting"]
    gateway --> identity["identity-service<br/>users · login"]
    gateway --> catalog["catalog-service<br/>products · categories"]
    gateway --> cart["cart-service<br/>Cart aggregate"]
    cart -- "validates products" --> catalog
    identity --> fakestore[("Fake Store API<br/>external, read-only")]
    catalog --> fakestore
    cart --> db[("PostgreSQL<br/>cart data")]
```

### Bounded contexts

| Service            | Responsibility                                                          | Data source                                     |
| ------------------ | ----------------------------------------------------------------------- | ----------------------------------------------- |
| `catalog-service`  | Browse products and categories                                          | Fake Store API through an anti-corruption layer |
| `cart-service`     | Create carts, add and remove items, checkout. Enforces the cart rules   | Own PostgreSQL database                         |
| `identity-service` | Login and user profile, issues JWTs                                     | Fake Store API                                  |
| `api-gateway`      | Single entry point: routing, authentication, rate limiting, CORS        | —                                               |
| `web`              | Vue 3 storefront, served by nginx, which forwards `/api` to the gateway | API gateway                                     |

Why carts have their own database: Fake Store does not persist write operations, so the cart service owns its data. See [ADR 0004](docs/adr/0004-fake-store-as-external-read-only-system.md).

### Inside each service

```text
src/
├── domain/             # Entities, value objects, aggregates, domain events, ports. No framework code.
├── application/        # Use cases that orchestrate the domain.
├── infrastructure/     # Adapters: HTTP clients, repositories, configuration.
├── interfaces/         # Express routes: request validation and mapping to use cases.
├── composition-root.ts # Creates and wires the service's dependencies.
└── main.ts             # Startup sequence.
```

Dependencies point inwards: `interfaces` → `application` → `domain` ← `infrastructure`. See [ADR 0003](docs/adr/0003-hexagonal-architecture-per-service.md).

### Shared chassis: `@fakestore/service-kit`

Technical building blocks every service needs live in one workspace package, [`packages/service-kit`](packages/service-kit): errors and Problem Details, request logging and correlation ids, configuration validation, retry and circuit breaker, and graceful shutdown. It contains **no domain code**: each bounded context keeps its own model. Extracting it removed the duplicated code that SonarQube Cloud reported (24.7 % before, 0 % after). See [ADR 0015](docs/adr/0015-microservice-chassis-package.md).

## Tech stack

- **Runtime:** Node.js (LTS), TypeScript in strict mode, ES modules
- **HTTP:** Express 5, Helmet, Zod for validation
- **Observability:** pino structured logs, request correlation with `x-request-id`, health endpoints
- **Errors:** RFC 9457 Problem Details
- **Resilience:** timeouts, retries with exponential backoff and jitter, circuit breaker, TTL cache with request coalescing
- **Quality:** Vitest, Supertest, Mock Service Worker, ESLint (type-aware rules), Prettier, Husky, lint-staged, commitlint
- **Security:** JWT (RS256) with `jose`, JWKS, API gateway with `http-proxy-middleware`, `express-rate-limit`, CORS
- **Persistence:** PostgreSQL 18 (`pg`, hand-written SQL, versioned migrations, optimistic locking), PGlite for tests
- **API contract:** OpenAPI 3.1 (contract first), Swagger UI, Redocly CLI lint, contract drift tests
- **Containers:** multi-stage, multi-architecture Docker images (non-root, read-only), Docker Compose, Docker secrets
- **CI/CD:** GitHub Actions, SonarQube Cloud (coverage and quality gate), GitHub Container Registry, Dependabot
- **Web:** Vue 3 (`<script setup>`), Vue Router, Pinia, vue-i18n (English and Spanish), Tailwind CSS 4, Vite, typed API client generated from OpenAPI (`openapi-typescript` + `openapi-fetch`), nginx
- **Web testing:** Vitest, Vue Test Utils, Mock Service Worker, Playwright, axe-core (WCAG 2.2 AA)
- **Cloud:** AWS (EC2 Graviton, CloudFront, ECR, S3, Systems Manager, CloudWatch, Budgets), Terraform, GitHub OIDC (no access keys)

## Getting started

Requirements: Node.js 26 (see `.nvmrc`), npm and Docker.

```bash
npm install
npm run check          # format, lint, OpenAPI lint, typecheck and tests (no Docker needed)
```

### Option A: the whole system in Docker

```bash
npm run secrets:generate   # once: JWT signing key in secrets/ (ignored by Git)
npm run stack:up           # build the images and start everything; waits until healthy
npm run test:smoke         # end-to-end checks through the gateway
```

Open the store at <http://localhost:8080> and sign in with the demo account `mor_2314` / `83r5^_` (the login page can fill it in). The API documentation is at <http://localhost:8080/docs>. Stop with `npm run stack:down`.

Browser tests expect the stub's sample data, so run them against the offline stack: `npm run stack:up:stub`, `npm run test:e2e:install` once (downloads Chromium for Playwright), then `npm run test:e2e`.

**Offline mode.** Fake Store blocks requests from data centers (for example CI runners), and it may be down. `npm run stack:up:stub` runs the same system against a local [Fake Store stub](tools/fake-store-stub/server.mjs) with sample data in Fake Store's format. See [ADR 0019](docs/adr/0019-fake-store-stub-for-hermetic-tests.md).

### Option B: development mode with hot reload

Stop the Docker stack first (`npm run stack:down`): both use port 3000. Copy the example settings once:

```bash
for service in catalog-service cart-service identity-service api-gateway; do
  cp services/$service/.env.example services/$service/.env
done
```

Then start the database and each service in its own terminal:

```bash
npm run db:up          # PostgreSQL in Docker on port 5433
npm run dev:catalog    # http://localhost:3001
npm run dev:cart       # http://localhost:3002 (creates its tables on startup)
npm run dev:identity   # http://localhost:3003
npm run dev:gateway    # http://localhost:3000  <- the only URL API clients use
npm run dev:web        # http://localhost:5173  <- the web app; Vite forwards /api to the gateway
```

Try it through the gateway (the demo users are [Fake Store's public test users](https://fakestoreapi.com/users), e.g. `mor_2314` / `83r5^_`):

```bash
curl "http://localhost:3000/api/products?limit=3"

TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "content-type: application/json" \
  -d '{"username": "mor_2314", "password": "83r5^_"}' | jq -r .data.accessToken)

curl -X POST http://localhost:3000/api/cart/items \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"productId": 1, "quantity": 2}'

curl http://localhost:3000/health/services
```

### Useful scripts

| Command                    | What it does                                       |
| -------------------------- | -------------------------------------------------- |
| `npm run check`            | Format check, lint, typecheck and tests            |
| `npm test`                 | Run all test suites                                |
| `npm run test:coverage`    | Tests with coverage (80% minimum per service)      |
| `npm run lint:fix`         | Fix lint issues                                    |
| `npm run format`           | Format the codebase                                |
| `npm run build`            | Compile every workspace                            |
| `npm run db:up`            | Start PostgreSQL in Docker and wait until healthy  |
| `npm run db:down`          | Stop the containers (data is kept)                 |
| `npm run openapi:lint`     | Lint the OpenAPI contract                          |
| `npm run secrets:generate` | Create the JWT signing key used by Docker Compose  |
| `npm run stack:up`         | Build and start the whole system in Docker         |
| `npm run stack:up:stub`    | Same, against the local Fake Store stub (offline)  |
| `npm run stack:logs`       | Follow the logs of every container                 |
| `npm run stack:down`       | Stop the whole system (data is kept)               |
| `npm run test:smoke`       | End-to-end smoke test against a running system     |
| `npm run test:e2e`         | Browser tests (Playwright + axe) against the stack |
| `npm run test:e2e:install` | Download the browser the Playwright tests use      |
| `npm run dev:web`          | Web app with hot reload on port 5173               |
| `npm run api:types`        | Regenerate the web app's API types from OpenAPI    |

## Public API (through the gateway)

Base URL: `http://localhost:3000`. Clients only talk to the gateway; services are internal.

The full contract is [`services/api-gateway/openapi.yaml`](services/api-gateway/openapi.yaml) (OpenAPI 3.1). The gateway serves it at `/openapi.json` and as **Swagger UI at `/docs`**. See [ADR 0017](docs/adr/0017-openapi-contract-first.md).

| Method | Path                                                    | Auth | Forwarded to                |
| ------ | ------------------------------------------------------- | ---- | --------------------------- |
| POST   | `/api/auth/login`                                       | —    | identity `POST /auth/login` |
| GET    | `/api/users/me`                                         | JWT  | identity `GET /users/me`    |
| GET    | `/api/products`, `/api/products/:id`                    | —    | catalog                     |
| GET    | `/api/categories`, `/api/categories/:category/products` | —    | catalog                     |
| \*     | `/api/cart/**`                                          | JWT  | cart (see Cart service API) |
| GET    | `/health/services`                                      | —    | readiness of every service  |
| GET    | `/docs`, `/openapi.json`                                | —    | API documentation           |

**Login response**

```json
{
  "data": {
    "accessToken": "eyJhbGciOiJSUzI1NiIsImtpZCI6...",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "user": {
      "id": 2,
      "username": "mor_2314",
      "email": "morrison@gmail.com",
      "firstName": "david",
      "lastName": "morrison",
      "displayName": "David Morrison"
    }
  }
}
```

**How authentication works**

```mermaid
sequenceDiagram
    participant W as Web app
    participant G as API gateway
    participant I as identity-service
    participant FS as Fake Store API
    participant C as cart-service
    W->>G: POST /api/auth/login {username, password}
    G->>I: POST /auth/login (rate limited: failed attempts)
    I->>FS: POST /auth/login (verify credentials)
    FS-->>I: 201 (Fake Store token is discarded)
    I->>FS: GET /users (profile; passwords are dropped by the ACL)
    I-->>W: our JWT signed with RS256 (15 min)
    W->>G: POST /api/cart/items + Authorization: Bearer JWT
    G->>G: verify signature, iss, aud, exp with cached JWKS
    G->>C: POST /cart/items + x-customer-id (from token sub)
    C-->>W: 200 cart
```

| Status | When                                                               |
| ------ | ------------------------------------------------------------------ |
| 401    | Missing, invalid, expired or foreign token; wrong credentials      |
| 429    | Too many requests, or too many failed logins (`RateLimit` headers) |
| 502    | A service is down                                                  |
| 503    | Tokens cannot be verified (public keys unavailable)                |
| 504    | A service did not answer in time                                   |

### Gateway configuration

| Variable                                                            | Default                                        | Description                             |
| ------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| `PORT`                                                              | `3000`                                         | HTTP port                               |
| `CATALOG_SERVICE_URL` / `CART_SERVICE_URL` / `IDENTITY_SERVICE_URL` | `http://localhost:3001` / `3002` / `3003`      | Downstream services                     |
| `JWT_JWKS_URL`                                                      | `http://localhost:3003/.well-known/jwks.json`  | Public keys to verify tokens            |
| `JWT_ISSUER` / `JWT_AUDIENCE`                                       | `fakestore-identity` / `fakestore-api`         | Expected token issuer and audience      |
| `CORS_ALLOWED_ORIGINS`                                              | `http://localhost:5173`                        | Comma-separated browser origins         |
| `RATE_LIMIT_MAX_REQUESTS`                                           | `300` per `RATE_LIMIT_WINDOW_MS` (60 s)        | Global limit per client IP              |
| `LOGIN_RATE_LIMIT_MAX_FAILURES`                                     | `10` per `LOGIN_RATE_LIMIT_WINDOW_MS` (15 min) | Failed logins per client IP             |
| `PROXY_TIMEOUT_MS`                                                  | `10000`                                        | Maximum wait for a service              |
| `TRUST_PROXY_HOPS`                                                  | `0`                                            | Reverse proxies in front (1 in Compose) |

### Identity configuration

| Variable                       | Default                    | Description                                                              |
| ------------------------------ | -------------------------- | ------------------------------------------------------------------------ |
| `PORT`                         | `3003`                     | HTTP port                                                                |
| `FAKE_STORE_BASE_URL`          | `https://fakestoreapi.com` | Credentials and user profiles                                            |
| `JWT_PRIVATE_KEY`              | — (required in production) | RS256 PKCS#8 key; `npm run keys:generate -w @fakestore/identity-service` |
| `JWT_PRIVATE_KEY_FILE`         | —                          | Path to the key instead (Docker secret); `npm run secrets:generate`      |
| `JWT_ACCESS_TOKEN_TTL_SECONDS` | `900`                      | Access token lifetime                                                    |

## Catalog service API

Internal base URL: `http://localhost:3001` (public through the gateway as `/api/products` and `/api/categories`)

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

## Cart service API

Internal base URL: `http://localhost:3002`. Clients call these endpoints through the gateway as `/api/cart/...` with a Bearer token; the gateway sets the required `x-customer-id` header from the token.

| Method | Path                     | Body                       | Description                                     |
| ------ | ------------------------ | -------------------------- | ----------------------------------------------- |
| GET    | `/cart`                  | —                          | Current active cart (404 if none)               |
| POST   | `/cart/items`            | `{ productId, quantity? }` | Add a product (creates the cart if needed)      |
| PATCH  | `/cart/items/:productId` | `{ quantity }`             | Change the quantity of a product                |
| DELETE | `/cart/items/:productId` | —                          | Remove a product                                |
| DELETE | `/cart/items`            | —                          | Empty the cart                                  |
| POST   | `/cart/checkout`         | —                          | Check out the cart                              |
| GET    | `/cart/orders`           | —                          | Order history (checked-out carts, newest first) |

```json
{
  "data": {
    "id": "0b6c1f6e-7f7a-4f0e-9b8e-3e1f2d4c5a6b",
    "customerId": 1,
    "status": "ACTIVE",
    "items": [
      {
        "productId": 1,
        "title": "Fjallraven - Foldsack No. 1 Backpack, Fits 15 Laptops",
        "image": "https://fakestoreapi.com/img/81fPKd-2AYL._AC_SL1500_t.png",
        "unitPrice": { "amount": 109.95, "amountInCents": 10995, "currency": "USD" },
        "quantity": 2,
        "subtotal": { "amount": 219.9, "amountInCents": 21990, "currency": "USD" }
      }
    ],
    "totalQuantity": 2,
    "total": { "amount": 219.9, "amountInCents": 21990, "currency": "USD" },
    "createdAt": "2026-12-05T15:00:00.000Z",
    "updatedAt": "2026-12-05T15:00:00.000Z",
    "checkedOutAt": null
  }
}
```

### Business rules

| Rule                                             | Status    |
| ------------------------------------------------ | --------- |
| 1 to 10 units per product                        | 422       |
| At most 20 different products per cart           | 422       |
| An empty cart cannot be checked out              | 422       |
| The product must exist in the catalog            | 404       |
| One active cart per customer; concurrent changes | 409       |
| Missing or invalid `x-customer-id`               | 401       |
| Catalog failing / unavailable                    | 502 / 503 |

### Configuration

| Variable                            | Default                 | Description                                |
| ----------------------------------- | ----------------------- | ------------------------------------------ |
| `PORT`                              | `3002`                  | HTTP port                                  |
| `DATABASE_URL`                      | — (required)            | PostgreSQL connection string               |
| `DATABASE_POOL_MAX`                 | `10`                    | Maximum pooled connections                 |
| `DATABASE_MIGRATE_ON_START`         | `true`                  | Apply pending migrations at startup        |
| `CATALOG_SERVICE_URL`               | `http://localhost:3001` | Catalog service base URL                   |
| `CATALOG_TIMEOUT_MS`                | `2000`                  | Timeout per catalog call                   |
| `CATALOG_MAX_RETRIES`               | `1`                     | Retries for transient catalog failures     |
| `CIRCUIT_BREAKER_FAILURE_THRESHOLD` | `5`                     | Consecutive failures that open the circuit |
| `CIRCUIT_BREAKER_RESET_TIMEOUT_MS`  | `30000`                 | Time the circuit stays open                |

### Adding a product, step by step

```mermaid
sequenceDiagram
    participant C as Client
    participant Cart as cart-service
    participant Cat as catalog-service
    participant DB as PostgreSQL
    C->>Cart: POST /cart/items (x-customer-id, x-request-id)
    Cart->>Cat: GET /products/1 (x-request-id forwarded)
    Cat-->>Cart: title, image, price
    Cart->>DB: load ACTIVE cart of the customer
    Cart->>Cart: cart.addItem() checks the business rules
    Cart->>DB: save in one transaction (optimistic locking)
    Cart->>Cart: publish domain events (CartItemAdded)
    Cart-->>C: 200 { data: cart }
```

### Testing the persistence layer

Repository and migration tests run on **PGlite** (PostgreSQL compiled to WebAssembly) by default, so `npm test` needs no Docker. To run the same tests against a real PostgreSQL as well:

```bash
npm run db:up
TEST_DATABASE_URL=postgres://cart:cart@localhost:5433/cart npm test -w @fakestore/cart-service
```

## Web app

The storefront in [`apps/web`](apps/web): browse and filter the catalog, sign in, change the cart, check out and see past orders. English and Spanish, light and dark themes. See [ADR 0020](docs/adr/0020-web-app-architecture.md).

```text
apps/web/
├── src/
│   ├── api/          # Typed client generated from the OpenAPI contract, Problem Details errors
│   ├── components/   # Generic UI: price tag, quantity stepper, status panel, header, toasts
│   ├── composables/  # Formatting (Intl), theme, page title, loading state
│   ├── features/     # One folder per screen group: catalog, auth, cart, orders, shell
│   ├── i18n/         # English and Spanish messages, compiled at build time
│   ├── router/       # Lazy-loaded routes, sign-in guard, safe redirects
│   └── stores/       # Pinia: session, cart, notifications
├── test/             # Unit and component tests (Vitest, Vue Test Utils, Mock Service Worker)
├── e2e/              # Browser tests (Playwright + axe) against the whole system
└── nginx/            # Production web server: same origin, caching, security headers
```

- **Typed end to end.** `npm run api:types` turns the gateway's `openapi.yaml` into TypeScript types; a path, parameter or body that does not match the contract does not compile.
- **The URL is the catalog's state.** Category, sort and maximum price live in the query string, so a reload or a shared link shows the same list.
- **The server owns the cart.** The app renders what the cart service answers and never recalculates totals; a `409` (the cart changed in another tab) reloads it.
- **Accessible.** Semantic landmarks and headings, visible focus, skip link, live regions, reduced motion. axe-core finds no WCAG 2.2 A/AA violations on any screen, in both themes and on a phone-sized screen.
- **Secure by default.** Strict Content-Security-Policy (no inline scripts, no `eval`): the theme script is a file and translations are precompiled. The access token lives in `sessionStorage` for at most 15 minutes ([ADR 0021](docs/adr/0021-access-token-storage-in-the-browser.md)).
- **Tested.** 74 unit and component tests (97 % line coverage) and 20 Playwright tests that fail on any uncaught error or CSP violation.

## Containers and CI/CD

**Images.** One multi-stage [`Dockerfile`](Dockerfile) builds every service (`--build-arg SERVICE=...`). The final image holds only compiled JavaScript and production dependencies, runs as the unprivileged `node` user, has a health check and no npm. Images are built for `linux/amd64` and `linux/arm64` (AWS Graviton). See [ADR 0016](docs/adr/0016-container-images-and-compose.md).

The web app has its own [`Dockerfile`](apps/web/Dockerfile): Node builds the static files, and the runtime image is unprivileged nginx with only the build output. nginx serves the app and forwards `/api` to the gateway, so the browser sees one origin: no CORS. See [ADR 0022](docs/adr/0022-same-origin-delivery-with-nginx.md).

**Compose.** [`docker-compose.yml`](docker-compose.yml) starts PostgreSQL, the four services and the web app in dependency order. The web app (port 8080) is the public entry point; the gateway is published on `127.0.0.1` only, for local tools. Every container we build has a read-only file system, no Linux capabilities, a memory limit and rotated logs. The JWT key is a Docker secret, never an environment variable.

**Pipeline.** Every push and pull request runs [`ci.yml`](.github/workflows/ci.yml); every green push to `main` ends with a deployment to AWS that waits for an approval. See [ADR 0018](docs/adr/0018-ci-pipeline.md) and [ADR 0024](docs/adr/0024-infrastructure-as-code-and-continuous-delivery.md).

```mermaid
flowchart LR
    push["push / pull request"] --> quality
    subgraph quality["quality"]
        direction TB
        q1["format · ESLint + SonarJS · OpenAPI lint"] --> q2["typecheck · build"]
        q2 --> q3["tests + coverage<br/>(PGlite and real PostgreSQL)"]
        q3 --> q4["SonarQube Cloud"]
    end
    push --> infra["infrastructure<br/>terraform fmt · validate<br/>ShellCheck"]
    quality --> e2e["e2e<br/>Docker Compose + Fake Store stub<br/>smoke test + Playwright + axe"]
    quality --> images["images × 5<br/>amd64 + arm64, SBOM"]
    images -- "main only" --> ghcr[("GitHub Container Registry")]
    e2e & images & infra -- "main only" --> approval{{"approval<br/>(production)"}}
    approval --> deploy["deploy<br/>Terraform · GHCR → ECR<br/>SSM Run Command · verify"]
```

## Deployment (AWS)

The store runs on AWS: one Graviton EC2 instance with the same Docker Compose stack, behind CloudFront for HTTPS. Terraform describes the environment, and GitHub Actions deploys each approved commit with short-lived OIDC credentials, promoting the exact images CI tested and rolling back automatically if they are unhealthy. Setup, operations and costs (about USD 19 per month): [infra/README.md](infra/README.md). Decisions: [ADR 0023](docs/adr/0023-aws-deployment-topology.md) and [ADR 0024](docs/adr/0024-infrastructure-as-code-and-continuous-delivery.md).

## Roadmap

- [x] **Phase 1 — Foundation:** monorepo, tooling, quality gates, ADRs, service skeleton
- [x] **Phase 2 — Catalog service:** product domain, Fake Store anti-corruption layer, resilience, caching
- [x] **Phase 3 — Cart service:** Cart aggregate and invariants, domain events, PostgreSQL persistence
- [x] **Phase 4 — Identity and API gateway:** login, JWT, routing, rate limiting
- [x] **Phase 5 — Containers and CI/CD:** shared chassis, Docker, Docker Compose, GitHub Actions, SonarQube Cloud, OpenAPI
- [x] **Phase 6 — Web app:** Vue 3 storefront, English and Spanish, dark mode, accessibility checks, Playwright, nginx
- [ ] **Phase 7 — Cloud:** AWS with Terraform, CloudFront and continuous delivery (first deployment pending)

## Architecture decision records

| ADR                                                                     | Decision                                                         |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [0001](docs/adr/0001-record-architecture-decisions.md)                  | Record architecture decisions                                    |
| [0002](docs/adr/0002-monorepo-with-npm-workspaces.md)                   | Monorepo with npm workspaces                                     |
| [0003](docs/adr/0003-hexagonal-architecture-per-service.md)             | Hexagonal architecture and DDD layers                            |
| [0004](docs/adr/0004-fake-store-as-external-read-only-system.md)        | Fake Store as an external read-only system                       |
| [0005](docs/adr/0005-no-shared-runtime-code-between-services.md)        | ~~No shared runtime code between services~~ (superseded by 0015) |
| [0006](docs/adr/0006-problem-details-for-http-errors.md)                | Problem Details (RFC 9457) for HTTP errors                       |
| [0007](docs/adr/0007-conventional-commits.md)                           | Conventional Commits enforced with Git hooks                     |
| [0008](docs/adr/0008-resilience-for-external-calls.md)                  | Resilience policies for calls to Fake Store                      |
| [0009](docs/adr/0009-money-in-minor-units.md)                           | Represent money as integer minor units                           |
| [0010](docs/adr/0010-cart-aggregate-design.md)                          | Cart aggregate design                                            |
| [0011](docs/adr/0011-cart-persistence-and-optimistic-locking.md)        | Cart persistence, optimistic locking and contract tests          |
| [0012](docs/adr/0012-service-communication-and-identity-propagation.md) | Service-to-service communication and identity propagation        |
| [0013](docs/adr/0013-jwt-access-tokens-with-jwks.md)                    | Own JWT access tokens signed with RS256 and published as JWKS    |
| [0014](docs/adr/0014-api-gateway-responsibilities.md)                   | API gateway responsibilities                                     |
| [0015](docs/adr/0015-microservice-chassis-package.md)                   | Microservice chassis package for cross-cutting code              |
| [0016](docs/adr/0016-container-images-and-compose.md)                   | Container images and local orchestration                         |
| [0017](docs/adr/0017-openapi-contract-first.md)                         | Contract-first OpenAPI for the public API                        |
| [0018](docs/adr/0018-ci-pipeline.md)                                    | Continuous integration pipeline                                  |
| [0019](docs/adr/0019-fake-store-stub-for-hermetic-tests.md)             | Fake Store stub for tests in data centers                        |
| [0020](docs/adr/0020-web-app-architecture.md)                           | Web app architecture                                             |
| [0021](docs/adr/0021-access-token-storage-in-the-browser.md)            | Access token storage in the browser                              |
| [0022](docs/adr/0022-same-origin-delivery-with-nginx.md)                | Same-origin delivery of the web app with nginx                   |
| [0023](docs/adr/0023-aws-deployment-topology.md)                        | AWS deployment topology                                          |
| [0024](docs/adr/0024-infrastructure-as-code-and-continuous-delivery.md) | Infrastructure as code and continuous delivery                   |

## License

[MIT](LICENSE)
