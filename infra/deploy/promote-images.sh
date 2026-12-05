#!/usr/bin/env bash
# "Build once, promote": copies the arm64 image of each service, exactly as CI built and tested
# it, from GitHub Container Registry to ECR. Nothing is rebuilt for production.
#
# Required environment: IMAGE_TAG (Git commit), IMAGE_REGISTRY (ECR prefix), AWS_REGION,
# GHCR_PREFIX (ghcr.io/<owner>/fakestore), GHCR_USER, GHCR_TOKEN.
set -euo pipefail

: "${IMAGE_TAG:?}" "${IMAGE_REGISTRY:?}" "${AWS_REGION:?}"
: "${GHCR_PREFIX:?}" "${GHCR_USER:?}" "${GHCR_TOKEN:?}"

images=(api-gateway catalog-service cart-service identity-service web)
ecr_host="${IMAGE_REGISTRY%%/*}"
repository_prefix="${IMAGE_REGISTRY#*/}"

command -v skopeo > /dev/null || sudo apt-get install -y --no-install-recommends skopeo

printf '%s' "$GHCR_TOKEN" | skopeo login ghcr.io --username "$GHCR_USER" --password-stdin
aws ecr get-login-password --region "$AWS_REGION" |
  skopeo login "$ecr_host" --username AWS --password-stdin

for image in "${images[@]}"; do
  # ECR tags are immutable: a commit that was already promoted is not copied again.
  if aws ecr describe-images --region "$AWS_REGION" --repository-name "$repository_prefix/$image" \
    --image-ids "imageTag=$IMAGE_TAG" > /dev/null 2>&1; then
    echo "$image:$IMAGE_TAG is already in ECR"
    continue
  fi
  echo "Promoting $image:$IMAGE_TAG"
  skopeo copy --retry-times 3 --override-os linux --override-arch arm64 \
    "docker://$GHCR_PREFIX-$image:sha-$IMAGE_TAG" \
    "docker://$IMAGE_REGISTRY/$image:$IMAGE_TAG"
done
