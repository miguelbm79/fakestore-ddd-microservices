# 18. Continuous integration pipeline

- Status: Accepted
- Date: 2026-12-05
- Amended by: [ADR 0019](0019-fake-store-stub-for-hermetic-tests.md) (the e2e job uses a Fake Store stub)

## Context

Every change must be checked the same way, whoever makes it, and the result must be visible on GitHub. Images built by the pipeline will be deployed to AWS in Phase 7.

## Decision

One GitHub Actions workflow (`.github/workflows/ci.yml`) runs on every push to `main` and every pull request. It has three jobs:

1. **quality**: format check, ESLint (including SonarJS rules), OpenAPI lint, type check, build, and tests with coverage. The cart's persistence tests also run against a **real PostgreSQL 18** service container (`TEST_DATABASE_URL`). Coverage is uploaded and sent to **SonarQube Cloud** (CI-based analysis instead of Automatic Analysis, because only CI can provide coverage).
2. **e2e** (after quality): builds the images, starts the whole system with **Docker Compose** and runs `npm run test:smoke` through the gateway against the real Fake Store API.
3. **images** (after quality, one job per service): multi-architecture images (`linux/amd64` and `linux/arm64` for AWS Graviton) with BuildKit layer caching, SBOM and provenance attestations. They are **pushed to GitHub Container Registry only from `main`**, tagged with the full commit SHA and `latest`.

Supply-chain and security practices:

- Third-party actions are **pinned to commit SHAs** (a tag can be moved; a SHA cannot). Dependabot updates them weekly, together with npm packages and the Docker base image.
- `permissions: contents: read` by default; only the image jobs get `packages: write`.
- `persist-credentials: false` on checkout; secrets are only read where needed, and the Sonar step is skipped when its token is not available (for example on forks).

## Consequences

- A red check on a pull request shows exactly which stage failed: style, types, tests, contract, analysis, the running system or the image build.
- Images are immutable and traceable: the SHA tag points to the exact commit that produced them, which Phase 7 deploys.
- The e2e job depends on the public Fake Store API; if it is down, that job fails while the others stay green.
