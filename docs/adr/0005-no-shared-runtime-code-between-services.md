# 5. No shared runtime code between services

- Status: Superseded by [ADR 0015](0015-microservice-chassis-package.md)
- Date: 2026-12-04

## Context

Services need similar building blocks (base error classes, value object helpers, logging setup). A shared library would avoid duplication, but every change to it would force all services to update and redeploy together, recreating a distributed monolith.

## Decision

Services do **not** share runtime code. Each service keeps its own small building blocks under `src/shared`. Only **development tooling** (TypeScript base config, ESLint, Prettier, commit rules) is shared at the repository root.

## Consequences

- Each service can evolve and be deployed independently, and could be moved to its own repository without changes.
- Some small, stable code is duplicated across services. This is accepted on purpose ("prefer duplication over the wrong abstraction").
- If a piece of shared code becomes large and stable, a versioned package can be reconsidered in a new ADR.
