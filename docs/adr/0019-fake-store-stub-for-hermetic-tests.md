# 19. Fake Store stub for tests in data centers

- Status: Accepted
- Date: 2026-12-05
- Amends: [ADR 0018](0018-ci-pipeline.md) (the e2e job no longer calls the real Fake Store API)

## Context

The first CI runs failed in the e2e job: every call from the catalog and identity services to `fakestoreapi.com` received **HTTP 403**. The same calls work from a home connection. Fake Store sits behind Cloudflare, which blocks requests from data-center IP ranges such as GitHub-hosted runners (Azure). Other projects using Fake Store report the same since late 2026.

Two consequences:

1. An end-to-end test that depends on a third party is not deterministic: it fails for reasons outside our code (blocking, outages, rate limits).
2. Any cloud deployment (Phase 7, AWS) may be blocked in the same way.

## Decision

Add a **Fake Store stub** (`tools/fake-store-stub`): a dependency-free Node.js server that reproduces the part of Fake Store's contract this system uses, including its quirks (an unknown id answers `200` with an empty body, a successful login answers `201`, a failed one answers `401` with plain text). Its data is a small sample in Fake Store's format: 8 products in the 4 categories and the 3 demo users.

- `docker-compose.stub.yml` adds the stub to the stack and points the catalog and identity services to it (`FAKE_STORE_BASE_URL`). `npm run stack:up:stub` starts the system in this offline mode.
- The CI **e2e** job always uses it (`COMPOSE_FILE=docker-compose.yml:docker-compose.stub.yml`). This is _service virtualization_: the test checks our system, not the availability of a third party.
- Local development keeps using the real Fake Store API by default.
- The services do not change: the anti-corruption layer cannot tell the stub from the real API.

## Consequences

- The e2e job is deterministic and does not need internet access to Fake Store.
- The stub can drift from the real API. It covers only the endpoints we use, the adapters' tests keep payloads in Fake Store's real format, and manual runs against the real API (`npm run stack:up`) still check the integration.
- Phase 7 must check whether the AWS outbound IP is blocked too. If it is, the cloud deployment can run in offline mode with this stub; that decision belongs to Phase 7.
