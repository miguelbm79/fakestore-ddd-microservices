# 24. Infrastructure as code and continuous delivery

- Status: Accepted
- Date: 2026-12-05
- Extends: [ADR 0018](0018-ci-pipeline.md) (the pipeline now ends with a deployment)

## Context

The AWS environment (ADR 0023) has to be reproducible, reviewable and deployable without anyone handling AWS access keys. A deployment must use the exact images that CI tested, and must not reach production without a person's approval.

## Decision

**Terraform for the environment.** `infra/terraform` describes every resource. The state is in S3 with versioning, encryption, TLS-only access and S3-native locking (`use_lockfile`, no DynamoDB table). Provider versions are pinned exactly. CI checks formatting and runs `terraform validate` on every push; Dependabot proposes provider updates.

**A small CloudFormation bootstrap for what Terraform itself needs.** Terraform cannot store its state in a bucket it has not created yet, and the pipeline cannot assume a role that does not exist. `infra/bootstrap/github-actions-oidc.yaml` is deployed once from the console and creates:

- the GitHub **OIDC provider**: GitHub Actions gets short-lived AWS credentials for each job. No access key is created, stored or rotated.
- the **deploy role**, which only jobs in this repository's `production` environment can assume. It has every service except IAM (`PowerUserAccess`), plus IAM actions limited to `fakestore-*` roles that carry a **permissions boundary**. Whatever policies Terraform writes, the roles it creates can only do what the EC2 host needs, so the pipeline cannot use them to escalate its privileges. The role can neither change the boundary nor itself.
- the **state bucket**.

**Continuous delivery with an approval.** The `deploy` job at the end of `ci.yml` runs after every green push to `main` (quality, infrastructure checks, end-to-end tests and images). It waits for a reviewer in the GitHub `production` environment, then:

1. `terraform plan` and `apply`: infrastructure changes go out with the code that needs them;
2. **build once, promote:** copies each service's arm64 image, as CI built it, from GHCR to ECR, tagged with the commit (immutable tags, scanned on push);
3. uploads the release bundle (Compose files, deploy script, stub) to S3;
4. runs `deploy.sh` on the instance with **SSM Run Command** (no SSH, no inbound port): secrets from SSM, `docker compose pull`, `up --wait` on the health checks, and an automatic **rollback** to the previous release if the new one is unhealthy;
5. checks the public site through CloudFront (pages, API, redirects, HSTS, CSP).

The same workflow can be started by hand to redeploy or to `destroy` the environment, with the same approval.

## Consequences

- No long-lived credentials exist: nothing to leak from GitHub, and access ends when the job ends. The trust is narrow (one repository, one environment with a reviewer), and the approval is the change-management gate.
- The images in production are bit-for-bit the ones the end-to-end tests ran against; a rollback is a revert commit, or redeploying a commit whose images are still in ECR.
- Terraform generates the JWT key and the database password, so they are also in the state. The state bucket is private and encrypted, and only the deploy role and account administrators can read it. Generating them on the instance would keep them out of the state, at the cost of more moving parts.
- The reviewer approves a commit, not a plan: the plan is printed in the job log. A separate plan job with a read-only role would let the reviewer see the plan first.
- `PowerUserAccess` is broader than this environment needs; the IAM limits above close the escalation path, and a tailored policy is the next step if the account hosts anything else.
