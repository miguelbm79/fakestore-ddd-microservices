#!/usr/bin/env bash
# Installs one release on the EC2 host. The deploy workflow downloads the release bundle from S3
# and runs this script through SSM Run Command (as root; there is no SSH).
#
# Required environment: IMAGE_TAG (Git commit), IMAGE_REGISTRY (ECR prefix), AWS_REGION.
# Optional: FAKE_STORE_MODE = stub (default; Fake Store blocks AWS addresses) or real.
#
# If the new version does not become healthy, the previous release is started again.
set -euo pipefail

: "${IMAGE_TAG:?IMAGE_TAG is required}"
: "${IMAGE_REGISTRY:?IMAGE_REGISTRY is required}"
: "${AWS_REGION:?AWS_REGION is required}"
FAKE_STORE_MODE="${FAKE_STORE_MODE:-stub}"

APP_DIR=/opt/fakestore/app
RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WAIT_SECONDS=300

log() {
  printf '[deploy] %s\n' "$*"
}

read_parameter() {
  aws ssm get-parameter --region "$AWS_REGION" --name "$1" --with-decryption \
    --query Parameter.Value --output text
}

start_stack() {
  docker compose up --detach --wait --wait-timeout "$WAIT_SECONDS" --no-build --remove-orphans
}

case "$FAKE_STORE_MODE" in
  stub) compose_files="docker-compose.yml:docker-compose.stub.yml:infra/deploy/docker-compose.aws.yml:infra/deploy/docker-compose.aws-stub.yml" ;;
  real) compose_files="docker-compose.yml:infra/deploy/docker-compose.aws.yml" ;;
  *)
    log "FAKE_STORE_MODE must be 'stub' or 'real', not '$FAKE_STORE_MODE'"
    exit 2
    ;;
esac

log "Waiting for the first-boot setup to finish"
# Exit code 2 = finished with recoverable warnings; 1 = the first boot failed.
cloud-init status --wait > /dev/null || test $? -eq 2

log "Installing release $IMAGE_TAG (Fake Store mode: $FAKE_STORE_MODE)"
rm -rf "$APP_DIR.previous" "$APP_DIR.failed"
if [ -d "$APP_DIR" ]; then
  mv "$APP_DIR" "$APP_DIR.previous"
fi
mv "$RELEASE_DIR" "$APP_DIR"
cd "$APP_DIR"

# Secrets: owner-only files, written fresh from SSM on every deployment.
umask 077
install -d -m 0700 secrets
read_parameter /fakestore/jwt-private-key > secrets/jwt-private-key.pem
chown 1000:1000 secrets/jwt-private-key.pem # the services run as the image's "node" user
chmod 0400 secrets/jwt-private-key.pem

# Compose reads .env from the project directory, so `docker compose ps|logs` work as is
# when an operator opens a shell here with SSM Session Manager.
cat > .env <<EOF
COMPOSE_FILE=$compose_files
IMAGE_REGISTRY=$IMAGE_REGISTRY
IMAGE_TAG=$IMAGE_TAG
AWS_REGION=$AWS_REGION
POSTGRES_PASSWORD=$(read_parameter /fakestore/postgres-password)
EOF

log "Pulling images"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "${IMAGE_REGISTRY%%/*}" > /dev/null
docker compose pull --quiet

log "Starting the new version"
if ! start_stack; then
  log "The new version did not become healthy. Last log lines:"
  docker compose logs --tail 30 --no-color || true
  if [ -d "$APP_DIR.previous" ]; then
    log "Rolling back to the previous release"
    cd /
    mv "$APP_DIR" "$APP_DIR.failed"
    mv "$APP_DIR.previous" "$APP_DIR"
    cd "$APP_DIR"
    start_stack
  fi
  exit 1
fi

docker compose ps --format 'table {{.Service}}\t{{.Status}}'
# Images older than a week are no longer needed here; ECR keeps the recent ones for rollbacks.
docker image prune --all --force --filter 'until=168h' > /dev/null || true
log "Release $IMAGE_TAG is live"
