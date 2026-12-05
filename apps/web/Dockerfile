# syntax=docker/dockerfile:1

# The Vue app as static files behind nginx, which also forwards /api to the gateway.
#   docker build -f apps/web/Dockerfile -t fakestore/web .
# The build context must be the repository root: npm workspaces share one lockfile.

ARG NODE_VERSION=26
ARG NGINX_VERSION=1.30

# ---- build: runs on the BUILD machine's platform; the output is plain HTML, CSS and JS ---------
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# Manifests first, so the dependency layer is cached until one of them changes.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/service-kit/package.json packages/service-kit/
COPY services/api-gateway/package.json services/api-gateway/
COPY services/cart-service/package.json services/cart-service/
COPY services/catalog-service/package.json services/catalog-service/
COPY services/identity-service/package.json services/identity-service/
# Only the web workspace's dependencies; no install scripts run (supply-chain hardening).
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts -w @fakestore/web

COPY tsconfig.base.json ./
COPY apps/web apps/web
RUN npm run build -w @fakestore/web

# ---- runtime: nginx without root, the built files, nothing else (target platform) -------------
FROM nginxinc/nginx-unprivileged:${NGINX_VERSION}-alpine AS runtime
LABEL org.opencontainers.image.source="https://github.com/miguelbm79/fakestore-ddd-microservices" \
      org.opencontainers.image.title="fakestore-web" \
      org.opencontainers.image.licenses="MIT"

COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/snippets/ /etc/nginx/snippets/
# Owned by root and read-only for nginx (uid 101): a compromised worker cannot rewrite the site.
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

EXPOSE 8080

# busybox wget ships with the Alpine base; /healthz is answered by nginx itself.
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
