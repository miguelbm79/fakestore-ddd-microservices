#!/usr/bin/env bash
# Checks a deployed store from the outside, through CloudFront. Usage: verify.sh https://<host>
set -euo pipefail

BASE_URL="${1:?Usage: verify.sh <https-base-url>}"
HTTP_URL="http://${BASE_URL#https://}"
failures=0

# Prints the HTTP status of a URL. Retries server errors for a while: right after a deployment,
# CloudFront can need a moment to reach the new containers.
status_of() {
  local url="$1" status=000
  for _ in $(seq 1 12); do
    status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$url" || true)"
    case "$status" in
      5* | 000) sleep 10 ;;
      *) break ;;
    esac
  done
  printf '%s' "$status"
}

has_header() {
  if curl -s -D - -o /dev/null --max-time 15 "$BASE_URL/" | grep -qi "^$1:"; then
    printf 'yes'
  else
    printf 'no'
  fi
}

check() {
  local description="$1" expected="$2" actual="$3"
  if [ "$actual" = "$expected" ]; then
    printf '  ok    %s\n' "$description"
  else
    printf '  FAIL  %s (expected %s, got %s)\n' "$description" "$expected" "$actual"
    failures=$((failures + 1))
  fi
}

echo "Verifying $BASE_URL"
check 'the store page loads' 200 "$(status_of "$BASE_URL/")"
check 'a client-side route loads (SPA fallback)' 200 "$(status_of "$BASE_URL/products/1")"
check 'the catalog API answers' 200 "$(status_of "$BASE_URL/api/products")"
check 'the cart rejects anonymous requests' 401 "$(status_of "$BASE_URL/api/cart")"
check 'the OpenAPI contract is published' 200 "$(status_of "$BASE_URL/openapi.json")"
check 'plain HTTP redirects to HTTPS' 301 "$(status_of "$HTTP_URL/")"
check 'HSTS header is present' yes "$(has_header strict-transport-security)"
check 'Content-Security-Policy is present' yes "$(has_header content-security-policy)"

if [ "$failures" -gt 0 ]; then
  echo "$failures check(s) failed"
  exit 1
fi
echo 'All checks passed'
