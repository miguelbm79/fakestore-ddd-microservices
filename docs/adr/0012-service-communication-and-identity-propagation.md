# 12. Service-to-service communication and identity propagation

- Status: Accepted
- Date: 2026-12-05

## Context

To add a product, the cart service needs its current title and price from the catalog service. Each request must also be attributable to a customer and traceable across services.

## Decision

**Synchronous REST for queries.** The cart calls `GET /products/:id` on the catalog service through a `ProductCatalog` port. The adapter applies the same resilience policies as ADR 0008 (timeout, retry with backoff, circuit breaker) and a tolerant reader for the response. A 404 from the catalog becomes "product not found"; outages become 502/503.

**Correlation id.** Every service accepts or creates an `x-request-id`, returns it in the response, includes it in every log line and forwards it on outgoing calls. The id is stored in `AsyncLocalStorage`, so adapters can read it without passing it through every function.

**Customer identity.** The cart service reads the customer from the `x-customer-id` header. In Phase 4 the API gateway validates the JWT, removes any `x-customer-id` sent by clients and sets it from the token. Requests without a valid header get `401`.

**Readiness.** `/health/ready` checks only the service's own database. A catalog outage degrades "add item" but must not take the cart service out of rotation, because viewing and checking out a cart still work.

## Alternatives considered

- **Asynchronous replication of the catalog** (events with product data): removes the runtime dependency, but adds a broker and eventual consistency the demo does not need yet.
- **Verifying the JWT in every service** (zero trust): stronger isolation; can be added later by sharing the gateway's public key.

## Consequences

- One request can be followed across services by searching logs for its `x-request-id`.
- The cart service trusts its network boundary; it must not be exposed publicly without the gateway.
