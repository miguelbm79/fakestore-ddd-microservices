# 4. Fake Store API as an external read-only system behind an anti-corruption layer

- Status: Accepted
- Date: 2026-12-04

## Context

[Fake Store API](https://fakestoreapi.com) provides products, categories, carts, users and a login endpoint. Its documentation states that write operations on products (`POST`, `PUT`, `PATCH`, `DELETE`) return a simulated response but **do not persist** any change.

If the cart flow relied on Fake Store writes, a user would add a product and never see it again.

## Decision

- Fake Store is treated as an **external system we do not own**.
- The **catalog** and **identity** services read from it through an **anti-corruption layer**: an adapter that calls the API and maps its JSON into our own domain model, so external naming and shapes never leak into the domain.
- The **cart** service **owns its data** and persists carts in its own PostgreSQL database. Carts from Fake Store may be imported once as seed data.
- Calls to Fake Store use timeouts, retries with backoff, a circuit breaker and caching.

## Consequences

- The demo behaves like a real store: carts survive restarts.
- Each microservice owns its data, a core microservices principle.
- The domain is protected if Fake Store changes its payloads; only the adapter changes.
- Product data shown in carts is a snapshot (price at the time it was added), which matches real e-commerce behaviour.
