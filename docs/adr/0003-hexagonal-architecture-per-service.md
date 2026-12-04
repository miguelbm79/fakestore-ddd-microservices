# 3. Hexagonal architecture and DDD layers in every service

- Status: Accepted
- Date: 2026-12-04

## Context

Business rules (for example, "a checked-out cart cannot be modified") must stay easy to test and must not depend on Express, HTTP clients or databases, which are likely to change.

## Decision

Every service follows hexagonal architecture (ports and adapters) organised in four layers:

| Layer            | Contains                                                                          | May depend on           |
| ---------------- | --------------------------------------------------------------------------------- | ----------------------- |
| `domain`         | Entities, value objects, aggregates, domain events, repository interfaces (ports) | nothing                 |
| `application`    | Use cases that orchestrate the domain                                             | `domain`                |
| `infrastructure` | Adapters: HTTP clients, database repositories, config, logging                    | `application`, `domain` |
| `interfaces`     | Inbound adapters: Express routes, controllers, request validation                 | `application`           |

Dependencies always point inwards. Concrete adapters are created and injected only in the composition root (`src/main.ts`).

## Consequences

- Domain logic is tested with plain unit tests, without servers or mocks of frameworks.
- An adapter (for example, the Fake Store HTTP client) can be replaced without touching business rules.
- More files and interfaces than a "controller calls the API" approach; this is a deliberate trade-off for maintainability.
