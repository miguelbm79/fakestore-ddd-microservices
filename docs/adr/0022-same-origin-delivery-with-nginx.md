# 22. Same-origin delivery of the web app with nginx

- Status: Accepted
- Date: 2026-12-05
- Amends: [ADR 0016](0016-container-images-and-compose.md) (the web app, not the gateway, is now the public entry point of the Compose stack)

## Context

The Vue app builds to static files. Something has to serve them, and the browser has to reach the API. If the app and the gateway had different origins (`:8080` and `:3000`), every API call would need CORS, including preflight requests for `Authorization` headers, and the Content-Security-Policy would have to allow a second origin.

## Decision

**One origin.** A `web` image runs **nginx** (`nginx-unprivileged`: uid 101, port 8080) with the built app, and forwards `/api/`, `/docs` and `/openapi.json` to the gateway. The browser only ever talks to one origin, so there is no CORS and the CSP can say `connect-src 'self'`. In development, Vite's proxy does the same, so the code never builds absolute URLs.

**Image.** A two-stage `apps/web/Dockerfile`: Node builds the app on the build machine's platform (the output is platform-independent), then only `dist/` and the nginx configuration are copied into the runtime image, owned by root and read-only for nginx. Multi-architecture like the services (amd64 and arm64).

**HTTP behavior** (`apps/web/nginx/`):

- Client-side routes: any unknown path answers `index.html`, so `/products/1` works on reload; a missing file under `/assets/` is a real `404`.
- Caching: files in `/assets/` have a content hash in their name and are cached for a year (`immutable`); `index.html` is `no-cache`, so a deployment is visible on the next visit. gzip for text.
- Security headers on the app's own responses: a strict CSP (`default-src 'self'`, images also from Fake Store, no inline scripts or styles, no `eval`, `frame-ancestors 'none'`), `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP and CORP. API responses keep the gateway's own headers.
- `/healthz` for the container health check, independent of the gateway.

**Edge concerns.**

- nginx **overwrites** `X-Forwarded-For` with the client address and the gateway trusts exactly one proxy hop (`TRUST_PROXY_HOPS=1`), so per-IP rate limits see real clients and a forged header has no effect.
- The gateway port is published on **127.0.0.1 only**: from outside the host, nginx is the only way in, which is what makes trusting that one hop safe.
- nginx generates a request id and sends it as `X-Request-Id`; its JSON access log, the gateway log and every service log share it, so the correlation id that already crosses the services now starts at the edge.
- nginx resolves the gateway through Docker's DNS on each request, so a recreated gateway container (new IP) is found without restarting nginx.

## Consequences

- The Compose stack has one public port (`8080`), as it would behind a load balancer on AWS (Phase 7). HTTPS and `Strict-Transport-Security` belong to that phase.
- The resolver address (`127.0.0.11`) and the upstream name (`api-gateway`) are Docker-specific; another platform (for example ECS with service discovery) would change two lines of configuration.
- Swagger UI is reachable through the web origin (`/docs`) as well as directly on the gateway.
