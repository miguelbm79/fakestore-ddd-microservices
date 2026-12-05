data "aws_caller_identity" "current" {}

locals {
  name       = "fakestore"
  account_id = data.aws_caller_identity.current.account_id

  # Images built by CI and promoted to ECR by the deploy workflow.
  images = ["api-gateway", "catalog-service", "cart-service", "identity-service", "web"]

  registry_host = "${local.account_id}.dkr.ecr.${var.aws_region}.amazonaws.com"

  # Created by infra/bootstrap: every role made here must carry it (see ADR 0024).
  permissions_boundary_arn = "arn:aws:iam::${local.account_id}:policy/fakestore-workload-boundary"
}
