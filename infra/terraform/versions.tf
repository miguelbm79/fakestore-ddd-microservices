terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.75.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
    tls = {
      source  = "hashicorp/tls"
      version = "4.4.2"
    }
  }

  # Remote state in the bucket created by infra/bootstrap. Bucket, key and region are passed to
  # `terraform init -backend-config=...` (see infra/README.md). use_lockfile = S3-native locking:
  # two applies at the same time cannot corrupt the state, and no DynamoDB table is needed.
  backend "s3" {
    use_lockfile = true
    encrypt      = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "fakestore-ddd-microservices"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}
