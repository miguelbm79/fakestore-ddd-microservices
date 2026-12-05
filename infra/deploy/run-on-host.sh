#!/usr/bin/env bash
# Runs deploy.sh on the instance through SSM Run Command (no SSH, no open port) and reports
# its output and result.
#
# Required environment: INSTANCE_ID, RELEASES_BUCKET, IMAGE_TAG, IMAGE_REGISTRY, AWS_REGION.
# Optional: FAKE_STORE_MODE (stub or real).
set -euo pipefail

: "${INSTANCE_ID:?}" "${RELEASES_BUCKET:?}" "${IMAGE_TAG:?}" "${IMAGE_REGISTRY:?}" "${AWS_REGION:?}"
FAKE_STORE_MODE="${FAKE_STORE_MODE:-stub}"

echo "Waiting for the SSM agent on $INSTANCE_ID"
ping=Unknown
for _ in $(seq 1 60); do
  ping="$(aws ssm describe-instance-information --region "$AWS_REGION" \
    --filters "Key=InstanceIds,Values=$INSTANCE_ID" \
    --query 'InstanceInformationList[0].PingStatus' --output text)"
  [ "$ping" = Online ] && break
  sleep 10
done
if [ "$ping" != Online ]; then
  echo "The instance did not register with Systems Manager"
  exit 1
fi

# Commands for the instance. $staging is expanded there, the rest here.
commands="$(jq -n \
  --arg bucket "$RELEASES_BUCKET" --arg tag "$IMAGE_TAG" --arg registry "$IMAGE_REGISTRY" \
  --arg region "$AWS_REGION" --arg mode "$FAKE_STORE_MODE" '[
    "set -euo pipefail",
    "cloud-init status --wait > /dev/null || test $? -eq 2",
    "staging=$(mktemp -d /opt/fakestore/release.XXXXXX)",
    "aws s3 cp \"s3://\($bucket)/releases/\($tag).tgz\" - --region \($region) | tar -xz -C \"$staging\"",
    "IMAGE_TAG=\($tag) IMAGE_REGISTRY=\($registry) AWS_REGION=\($region) FAKE_STORE_MODE=\($mode) bash \"$staging/infra/deploy/deploy.sh\""
  ]')"

command_id="$(aws ssm send-command --region "$AWS_REGION" \
  --instance-ids "$INSTANCE_ID" \
  --document-name AWS-RunShellScript \
  --comment "fakestore ${IMAGE_TAG:0:12}" \
  --parameters "$(jq -n --argjson commands "$commands" '{commands: $commands, executionTimeout: ["1200"]}')" \
  --query Command.CommandId --output text)"
echo "SSM command $command_id sent"

status=Pending
for _ in $(seq 1 130); do
  sleep 10
  status="$(aws ssm get-command-invocation --region "$AWS_REGION" \
    --command-id "$command_id" --instance-id "$INSTANCE_ID" \
    --query Status --output text 2> /dev/null || echo Pending)"
  case "$status" in
    Pending | InProgress | Delayed) ;;
    *) break ;;
  esac
done

for stream in StandardOutputContent StandardErrorContent; do
  aws ssm get-command-invocation --region "$AWS_REGION" \
    --command-id "$command_id" --instance-id "$INSTANCE_ID" \
    --query "$stream" --output text || true
done

echo "Deployment on the instance: $status"
[ "$status" = Success ]
