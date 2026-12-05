# syntax=docker/dockerfile:1

# One Dockerfile for every Node.js service in the monorepo. Pick the service at build time:
#   docker build --build-arg SERVICE=catalog-service --build-arg PORT=3001 -t fakestore/catalog-service .
# The build context must be the repository root, because services depend on packages/service-kit.

ARG NODE_VERSION=26

# ---- toolchain: runs on the BUILD machine's platform, even for arm64 images ---------------------
# Installing and compiling natively is much faster than under emulation. It is safe because
# every dependency is pure JavaScript: if a native addon is ever added, run prod-deps on the
# target platform instead.
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-alpine AS toolchain
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# ---- manifests: only package.json files and the lockfile --------------------------------------
# Dependency layers are cached until one of these files changes, not on every code change.
FROM toolchain AS manifests
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/service-kit/package.json packages/service-kit/
COPY services/api-gateway/package.json services/api-gateway/
COPY services/cart-service/package.json services/cart-service/
COPY services/catalog-service/package.json services/catalog-service/
COPY services/identity-service/package.json services/identity-service/

# ---- build: all dependencies (TypeScript included), compile the kit, then the service --------
FROM manifests AS build
ARG SERVICE
RUN test -n "$SERVICE" || (echo "Build argument SERVICE is required" && exit 1)
# --ignore-scripts: no install scripts run (supply-chain hardening; Husky is not needed here).
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/service-kit packages/service-kit
COPY services/${SERVICE} services/${SERVICE}
RUN npm run build -w @fakestore/service-kit -w @fakestore/${SERVICE}

# ---- prod-deps: production dependencies of this service only ----------------------------------
FROM manifests AS prod-deps
ARG SERVICE
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts -w @fakestore/${SERVICE}

# ---- runtime: compiled code + production dependencies, nothing else (target platform) ---------
FROM node:${NODE_VERSION}-alpine AS runtime
ARG SERVICE
ARG PORT
LABEL org.opencontainers.image.source="https://github.com/miguelbm79/fakestore-ddd-microservices" \
      org.opencontainers.image.title="fakestore-${SERVICE}" \
      org.opencontainers.image.licenses="MIT"
ENV NODE_ENV=production \
    PORT=${PORT}
WORKDIR /app

COPY --from=prod-deps /app/package.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/packages/service-kit/package.json packages/service-kit/
COPY --from=build /app/packages/service-kit/dist packages/service-kit/dist
# package.json plus optional runtime assets: the gateway serves its OpenAPI contract.
# (A wildcard that matches nothing is skipped, so other services build unchanged.)
COPY --from=build /app/services/${SERVICE}/package.json /app/services/${SERVICE}/openapi.yam[l] \
     services/${SERVICE}/
COPY --from=build /app/services/${SERVICE}/dist services/${SERVICE}/dist

# The app never runs npm or yarn: removing them leaves less for vulnerability scanners to flag.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
    /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

# Files stay owned by root and read-only for the app: a compromised process cannot rewrite them.
USER node
WORKDIR /app/services/${SERVICE}
EXPOSE ${PORT}

# No curl/wget needed: Node's built-in fetch checks the liveness endpoint.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health/live').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# Run node directly (not "npm start") so SIGTERM reaches the app and graceful shutdown works.
CMD ["node", "dist/main.js"]
