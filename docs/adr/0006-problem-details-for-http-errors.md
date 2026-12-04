# 6. Problem Details (RFC 9457) for HTTP errors

- Status: Accepted
- Date: 2026-12-04

## Context

Clients (the API gateway and the web app) need a predictable error format to show messages and to debug failures across services.

## Decision

All services return errors as `application/problem+json` following [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457):

```json
{
  "type": "about:blank",
  "title": "Not Found",
  "status": 404,
  "detail": "Product 99 not found.",
  "instance": "/products/99",
  "code": "NOT_FOUND",
  "requestId": "1697bfac-526c-465f-98c2-7336bd8a786d"
}
```

- `code` is a stable, machine-readable identifier.
- `requestId` matches the `x-request-id` header, which is propagated between services to correlate logs.
- Errors are translated to HTTP in one error-handling middleware. Unexpected errors are logged with full details but returned to the client as a generic `500` so internal information never leaks.

## Consequences

- One error contract across every service and the gateway.
- Domain and application code throw meaningful errors without knowing about HTTP status codes.
