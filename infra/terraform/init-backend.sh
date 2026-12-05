#!/usr/bin/env bash
# Connects Terraform to the remote state created by infra/bootstrap. Run from infra/terraform
# with AWS credentials for the target account (the deploy workflow does this with OIDC).
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-2}"
account_id="$(aws sts get-caller-identity --query Account --output text)"

terraform init -input=false \
  -backend-config="bucket=fakestore-tfstate-$account_id-$AWS_REGION" \
  -backend-config="key=production/terraform.tfstate" \
  -backend-config="region=$AWS_REGION"
