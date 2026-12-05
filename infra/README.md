# Infrastructure and deployment (AWS)

The store runs on AWS in `us-east-2` (Ohio): one Graviton EC2 instance runs the same Docker Compose stack as a laptop, and CloudFront is the public HTTPS entry point. Terraform describes every resource, and GitHub Actions deploys with short-lived OIDC credentials: there are no AWS access keys anywhere. See [ADR 0023](../docs/adr/0023-aws-deployment-topology.md) and [ADR 0024](../docs/adr/0024-infrastructure-as-code-and-continuous-delivery.md).

```mermaid
flowchart LR
    user(["Browser"]) -- HTTPS --> cf["CloudFront<br/>*.cloudfront.net · HSTS<br/>edge cache for /assets"]
    cf -- "HTTP :8080<br/>(security group: CloudFront only)" --> host
    subgraph vpc["VPC 10.20.0.0/16 · public subnet"]
        subgraph host["EC2 t4g.small (arm64) · Amazon Linux 2023 · Docker Compose"]
            web["web (nginx)"] --> gw["api-gateway"]
            gw --> svc["catalog · identity · cart"]
            svc --> stub["Fake Store stub"]
            svc --> pg[("PostgreSQL")]
        end
        pg -.- ebs[("EBS data volume")]
    end
    host -- "pull" --> ecr[("ECR")]
    host -- "secrets" --> ssm[("SSM Parameter Store")]
    host -- "logs" --> cw[("CloudWatch Logs")]
```

## Layout

| Path                                     | What it is                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `bootstrap/github-actions-oidc.yaml`     | CloudFormation, deployed once by hand: GitHub OIDC trust, deploy role, Terraform state bucket    |
| `terraform/`                             | Everything else: VPC, security group, EC2, EBS, IAM, ECR, S3, SSM parameters, CloudFront, budget |
| `terraform/templates/user-data.sh.tftpl` | First boot: Docker, Compose plugin (verified checksum), swap, data volume                        |
| `deploy/deploy.sh`                       | Runs on the instance for each release; rolls back if the new version is unhealthy                |
| `deploy/docker-compose.aws.yml`          | Production overrides: ECR images, secrets, CloudWatch logs, no published database port           |
| `deploy/promote-images.sh`               | Copies the images CI built from GHCR to ECR (build once, promote)                                |
| `deploy/run-on-host.sh`                  | Sends `deploy.sh` to the instance with SSM Run Command and waits for the result                  |
| `deploy/verify.sh`                       | Checks the public site after a deployment                                                        |

## First-time setup

1. **Bootstrap (AWS console, once).** CloudFormation → _Create stack_ → _Upload a template file_ → `infra/bootstrap/github-actions-oidc.yaml`. Name it `fakestore-bootstrap`, keep the defaults, tick _I acknowledge that AWS CloudFormation might create IAM resources with custom names_, create. Copy the `DeployRoleArn` output.
2. **GitHub environment.** _Settings → Environments → New environment_ `production`. Add yourself as a _Required reviewer_ and limit _Deployment branches_ to `main`.
3. **GitHub variables.** _Settings → Secrets and variables → Actions → Variables_ (repository level): `AWS_ROLE_ARN` = the role ARN, `ALERT_EMAIL` = where budget alerts go. An ARN is not a secret.
4. **Deploy.** Push to `main`. When CI is green, the _Deploy_ job waits for your approval; approve it. The first run takes about 15 minutes (CloudFront distribution, instance first boot). The job summary shows the store's URL.

## Day to day

- **Every push to `main`** runs CI and, after your approval, deploys that commit: Terraform applies infrastructure changes, the images are promoted to ECR, the release bundle goes to S3, and the instance installs it. If the new containers do not become healthy, `deploy.sh` restarts the previous release and the job fails.
- **Redeploy main by hand:** _Actions → Deploy → Run workflow_ (`deploy`).
- **Roll back:** revert the commit and push. Every image stays in ECR (the last 10 per service).
- **Shell on the instance:** _EC2 → Instances → Connect → Session Manager_ (no SSH key, no open port). Then `cd /opt/fakestore/app && sudo docker compose ps`.
- **Logs:** CloudWatch → Log groups → `/fakestore/app`, one stream per container. Logs Insights finds a request across services by its `requestId`.

## Costs

The account is on the AWS Free plan: credits for up to 6 months. Approximate monthly cost of this environment, taken from the credits:

| Item                             | Approximate USD per month                 |
| -------------------------------- | ----------------------------------------- |
| EC2 t4g.small, on demand         | 12.30                                     |
| EBS gp3, 20 GB root + 8 GB data  | 2.25                                      |
| Public IPv4 address (Elastic IP) | 3.65                                      |
| CloudFront                       | 0 (always free up to 1 TB, 10 M requests) |
| ECR, S3, SSM, CloudWatch Logs    | under 1                                   |
| **Total**                        | **about 19**                              |

A monthly AWS Budget (USD 25 before credits) emails `ALERT_EMAIL` at 80 % of actual and 100 % of forecasted spending.

**Stop paying:** _Actions → Deploy → Run workflow → destroy_ deletes everything Terraform created, data included. The bootstrap stack (role and state bucket, both free) stays; delete it from the CloudFormation console if you are done for good (empty the state bucket first).
