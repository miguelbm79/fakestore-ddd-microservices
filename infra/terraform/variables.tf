variable "aws_region" {
  description = "AWS region for every regional resource."
  type        = string
  default     = "us-east-2"
}

variable "environment" {
  description = "Environment name, used in tags."
  type        = string
  default     = "production"
}

variable "instance_type" {
  description = "EC2 instance type. Must be Graviton (arm64): the AMI and the Compose binary are arm64."
  type        = string
  default     = "t4g.small"

  validation {
    condition     = can(regex("^[a-z]+[0-9]+g[a-z]*\\.", var.instance_type))
    error_message = "Use a Graviton (arm64) instance type, such as t4g.small."
  }
}

variable "root_volume_gb" {
  description = "Root disk: operating system, Docker images and container logs."
  type        = number
  default     = 20
}

variable "data_volume_gb" {
  description = "Separate disk for PostgreSQL data, so the instance can be replaced without losing it."
  type        = number
  default     = 8
}

variable "alert_email" {
  description = "Email for budget alerts. Empty: the budget exists but sends no email."
  type        = string
  default     = ""
}

variable "monthly_budget_usd" {
  description = "Monthly cost budget in USD, before credits."
  type        = number
  default     = 25
}

variable "log_retention_days" {
  description = "How long CloudWatch keeps container logs."
  type        = number
  default     = 14
}

variable "docker_compose_version" {
  description = "Docker Compose plugin installed on the host."
  type        = string
  default     = "5.8.1"
}

variable "docker_compose_sha256" {
  description = "SHA-256 of docker-compose-linux-aarch64 for that version (from the release's checksums.txt)."
  type        = string
  default     = "e169103deb35aa6633a78eca0a2a0658275d573dd689a33c839c71badfa00cce"
}
