# 7. Conventional Commits enforced with Git hooks

- Status: Accepted
- Date: 2026-12-04

## Context

A readable history makes it easy to understand how the project evolved and enables automated changelogs and semantic versioning later.

## Decision

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `<type>: <summary>`, for example `feat: Add product catalog endpoints`.
- Common types: `feat` (new behaviour), `fix` (bug fix), `test`, `docs`, `refactor`, `chore` (tooling), `ci`, `build`.
- **Husky** runs two Git hooks:
  - `pre-commit`: **lint-staged** runs ESLint and Prettier only on staged files.
  - `commit-msg`: **commitlint** rejects messages that do not follow the convention.
- The `subject-case` rule is disabled so summaries can start with a capital letter.

## Consequences

- Broken formatting or lint errors never reach the repository.
- The history reads as a list of meaningful changes.
