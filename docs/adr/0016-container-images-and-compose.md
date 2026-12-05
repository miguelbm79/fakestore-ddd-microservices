# 16. Container images and local orchestration

- Status: Accepted
- Date: 2026-12-05

## Context

The services must run the same way on a laptop, in CI and on AWS (Phase 7). They share the monorepo layout: each one depends on `packages/service-kit` (ADR 0015).

## Decision

**One parameterized, multi-stage `Dockerfile`** at the repository root builds every service (`--build-arg SERVICE=... --build-arg PORT=...`):

1. `manifests`: copies only `package.json` files and the lockfile, so dependency layers stay cached until dependencies change.
2. `build`: `npm ci`, then compiles the kit and the selected service with TypeScript.
3. `prod-deps`: `npm ci --omit=dev -w <service>` installs only that service's production dependencies.
4. `runtime`: `node:26-alpine` with the compiled code and production dependencies only.

Runtime hardening:

- Runs as the unprivileged `node` user; application files stay owned by root (read-only for the app).
- npm and yarn are removed from the final image (the app never uses them).
- `HEALTHCHECK` with Node's built-in `fetch` (no curl in the image).
- `CMD ["node", "dist/main.js"]`, not `npm start`, so `SIGTERM` reaches the app (graceful shutdown).
- `npm ci --ignore-scripts`: dependency install scripts never run during the build.

**`docker-compose.yml`** runs the whole system: PostgreSQL plus the four services, started in dependency order with `depends_on: condition: service_healthy`. Only the gateway publishes a port. Every Node.js container is `read_only`, drops all Linux capabilities, sets `no-new-privileges`, runs with `init: true`, has a memory limit and rotated logs.

**Secrets as files.** The JWT private key is a Docker secret mounted at `/run/secrets/jwt_private_key` and read through `JWT_PRIVATE_KEY_FILE` (the `_FILE` convention of official images). It never appears in environment variables or `docker inspect`.

## Consequences

- One file to maintain for four images; a new service only needs a new `COPY` line for its `package.json`.
- Images contain no TypeScript, test or lint tooling.
- Outside Swarm, Compose mounts file secrets with their host owner and mode. The key generator gives the file to uid 1000 (the container's `node` user) when it runs as root.
- `npm run db:up` still starts only PostgreSQL for local development with hot reload.
