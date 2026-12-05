# 23. AWS deployment topology

- Status: Accepted
- Date: 2026-12-05

## Context

Phase 7 puts the system on the internet. Constraints:

- The AWS account is on the Free plan: credits for up to 6 months, so the monthly cost decides how long the demo lives.
- The system is already packaged as a Docker Compose stack: 4 services, the web app (nginx), PostgreSQL and, when needed, the Fake Store stub. The images are multi-architecture (amd64 and arm64).
- Fake Store answers 403 to AWS addresses, as it does to GitHub runners (checked from CloudShell in `us-east-2`).
- It needs HTTPS, and no domain was bought.

Options considered, per month:

| Option                                  | Approximate cost | Notes                                                                   |
| --------------------------------------- | ---------------- | ----------------------------------------------------------------------- |
| One EC2 instance + Compose + CloudFront | USD 19           | Same Compose as development; one machine to operate                     |
| Same, with PostgreSQL on RDS            | USD 30           | Managed backups and patching                                            |
| ECS Fargate + ALB + RDS                 | USD 70–90        | No servers, rolling deployments, scales out; credits last 2 or 3 months |

## Decision

**One Graviton instance running Docker Compose, behind CloudFront.**

- **Compute:** EC2 `t4g.small` (2 vCPU, 2 GiB, arm64, Free plan eligible) with Amazon Linux 2023 and 1 GiB of swap. Graviton costs less than the same x86 size; the images are already built for arm64. Standard CPU credits, so a busy instance slows down instead of adding charges.
- **Data:** PostgreSQL keeps its files on a separate encrypted EBS volume. The instance is disposable: replacing it (new AMI, new user data) keeps the data.
- **Edge:** CloudFront with its free `*.cloudfront.net` certificate gives HTTPS, HTTP/2 and HTTP/3, HSTS, and caches the hashed `/assets/*` files at the edge. The API and the app are never cached; CloudFront forwards every header (including `Authorization`) and cookie.
- **Network:** a dedicated VPC with one public subnet and no NAT gateway. The security group accepts only CloudFront's managed prefix list on port 8080, and sends only HTTPS out. No SSH: shell access and deployments go through AWS Systems Manager.
- **Client IP:** CloudFront appends the viewer's address to `X-Forwarded-For`; on AWS, nginx takes that address as the client (`real_ip`), which is safe because nothing else can reach it. The gateway keeps trusting one hop (ADR 0022), so per-IP rate limits still see real visitors.
- **Instance identity:** an IAM role with only what the host needs (pull from its ECR repositories, read its two SSM parameters and release bundles, write its log group), capped by a permissions boundary. IMDSv2 is required with a hop limit of 1: the host can use the role, containers cannot reach it.
- **Fake Store:** production runs in offline mode with the stub (ADR 0019), selected by the `FAKE_STORE_MODE` variable. Product photos still load, because the visitor's browser requests them from Fake Store directly.
- **Secrets:** the JWT signing key and the database password are SSM SecureString parameters, read at each deployment into owner-only files on the instance.
- **Logs and cost:** Docker's `awslogs` driver sends every container's logs to CloudWatch (14 days); an AWS Budget emails at 80 % of USD 25 per month.

## Consequences

- About USD 19 per month: the credits cover the whole Free plan period. One instance means no high availability: an instance or zone failure takes the store down until it is replaced, and a deployment restarts containers (seconds of errors).
- **Traffic between CloudFront and the instance is plain HTTP.** A public certificate cannot be issued for an `ec2-…amazonaws.com` name. Viewers always use HTTPS, and the origin only accepts CloudFront. To encrypt that hop too: a custom domain with a certificate on the instance, or a CloudFront VPC origin (private instance, which would need a NAT gateway or VPC endpoints for its outbound traffic).
- The security group admits any CloudFront distribution, not only ours. A secret header added by our distribution and checked by nginx would close that gap.
- Skipped on purpose for cost (a scanner such as Checkov reports them): AWS WAF, customer-managed KMS keys, VPC flow logs, CloudFront access logs and cross-region replication.
- The path to more scale is in place: the images, health checks and configuration by environment variables would run unchanged on ECS Fargate behind an ALB, with RDS for PostgreSQL.
