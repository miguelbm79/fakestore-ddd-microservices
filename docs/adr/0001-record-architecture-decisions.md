# 1. Record architecture decisions

- Status: Accepted
- Date: 2026-12-04

## Context

Architectural choices in this project (how services are split, where data lives, which patterns are used) need to be explained to reviewers and remembered by the team. Code shows _what_ was built, not _why_.

## Decision

We record every significant decision as an Architecture Decision Record (ADR) in `docs/adr`, using a short format: context, decision, consequences. ADRs are immutable once accepted; a new ADR supersedes an old one when a decision changes.

## Consequences

- Reviewers can understand the reasoning behind the design without reading all the code.
- Writing an ADR forces us to compare alternatives before committing to one.
- ADRs add a small documentation cost to each significant change.
