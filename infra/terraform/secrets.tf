# Secrets live in SSM Parameter Store (SecureString, encrypted with KMS). The host reads them at
# each deployment; they never appear in user data, images, logs or GitHub.
#
# Trade-off: Terraform generates them, so their values are also in the Terraform state. The state
# bucket is private, encrypted and TLS-only; only the deploy role and account administrators can
# read it (ADR 0024).

resource "tls_private_key" "jwt" {
  algorithm = "RSA"
  rsa_bits  = 2048
}

resource "aws_ssm_parameter" "jwt_private_key" {
  name        = "/${local.name}/jwt-private-key"
  description = "RS256 key (PKCS#8 PEM) that the identity service signs access tokens with"
  type        = "SecureString"
  value       = tls_private_key.jwt.private_key_pem_pkcs8
}

resource "random_password" "postgres" {
  length  = 32
  special = false # it goes inside a connection URL
}

resource "aws_ssm_parameter" "postgres_password" {
  name        = "/${local.name}/postgres-password"
  description = "Password of the cart database user"
  type        = "SecureString"
  value       = random_password.postgres.result
}
