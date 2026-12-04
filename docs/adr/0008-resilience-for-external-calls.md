# 8. Resilience policies for calls to Fake Store API

- Status: Accepted
- Date: 2026-12-04

## Context

The catalog depends on Fake Store API, a public service we do not control. It can be slow, return errors, or be unreachable. Without protection, one slow dependency ties up our requests and cascades into a full outage.

## Decision

Every call to Fake Store goes through these policies, from the outside in:

```text
cache -> retry -> circuit breaker -> timeout -> HTTP request
```

| Policy              | Setting (default)                               | Purpose                                                     |
| ------------------- | ----------------------------------------------- | ----------------------------------------------------------- |
| **Cache**           | 5 min TTL, 500 entries, request coalescing      | Most reads never reach Fake Store; data changes rarely      |
| **Retry**           | 2 retries, exponential backoff with full jitter | Absorb brief network glitches and 5xx/429 responses         |
| **Circuit breaker** | Opens after 5 consecutive failures, for 30 s    | Fail fast while Fake Store is down, give it time to recover |
| **Timeout**         | 3 s per attempt                                 | Never wait forever for a response                           |

Rules:

- Only **transient** errors are retried: network failures, timeouts, `5xx` and `429`. A `404`, a malformed payload or a rejection by the open circuit is not retried.
- The **circuit breaker sits inside the retry**, so it sees every attempt, and retrying stops as soon as the circuit opens.
- In **half-open** state only one trial request is allowed; its result closes or reopens the circuit.
- Client-facing errors: `502 Bad Gateway` when Fake Store fails, `503 Service Unavailable` with a `Retry-After` header while the circuit is open.
- All settings are environment variables, so they can be tuned without code changes.

## Alternatives considered

- **Libraries (opossum, cockatiel):** production-grade, but the policies are small enough to implement and unit test here, which keeps the behaviour explicit and easy to explain. Swapping in a library later only affects `src/infrastructure`.

## Consequences

- When Fake Store is down, the catalog answers in milliseconds instead of piling up slow requests.
- Cached data is served even while Fake Store is unavailable, until it expires.
- In-memory caches are per instance; with several instances a shared cache (e.g. Redis) would be needed.
