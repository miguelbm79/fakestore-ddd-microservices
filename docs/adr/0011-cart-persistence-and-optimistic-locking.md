# 11. Cart persistence: PostgreSQL, optimistic locking and contract tests

- Status: Accepted
- Date: 2026-12-05

## Context

Carts must survive restarts (Fake Store does not persist writes, see ADR 0004). Two browser tabs or a retried request can modify the same cart at the same time.

## Decision

**Storage.** PostgreSQL with two tables, `carts` and `cart_items`. The repository uses `pg` with hand-written SQL and a small data mapper, so the domain model has no ORM annotations or base classes.

**Whole-aggregate writes.** `save(cart)` runs in one transaction: insert or update the `carts` row, then rewrite the cart's items. Items have no life outside their cart.

**Optimistic locking.** `carts.version` increases on every save. An update only succeeds with `WHERE id = $1 AND version = $2`; zero rows updated means someone else saved first, and the request fails with `409 Conflict` instead of silently overwriting their change.

**Database-level rules.** Constraints duplicate the most important invariants as a safety net: a partial unique index allows only one `ACTIVE` cart per customer, `CHECK` constraints keep quantities between 1 and 10 and prices non-negative.

**Migrations.** Versioned migrations live in code (`src/infrastructure/persistence/migrations.ts`), run in a single transaction and take a PostgreSQL advisory lock, so several instances starting at once cannot apply them twice. They run at startup when `DATABASE_MIGRATE_ON_START=true`; production can disable this and run them as a deployment step.

**Tests.** Repository and migration tests are written once and run against every available engine:

- **PGlite** (PostgreSQL compiled to WebAssembly, in-process): always, with no Docker needed.
- **Real PostgreSQL**: when `TEST_DATABASE_URL` is set (locally or in CI).

## Alternatives considered

- **ORM (Prisma, TypeORM):** faster to start, but pushes persistence concerns into the model and hides the SQL that interviewers and reviewers want to see.
- **Testcontainers only:** the most realistic, but requires Docker for every test run. PGlite keeps `npm test` self-contained, and the real engine still runs in CI.

## Consequences

- Lost updates are impossible; clients get a clear 409 and can retry.
- The service owns its schema and can evolve it independently.
- Rewriting all items on each save is simple and fine for carts of at most 20 lines.
