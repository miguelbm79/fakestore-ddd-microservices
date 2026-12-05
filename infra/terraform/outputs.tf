output "site_url" {
  description = "Public address of the store."
  value       = "https://${aws_cloudfront_distribution.store.domain_name}"
}

output "instance_id" {
  description = "EC2 instance that runs the stack (deployments and shell access go through SSM)."
  value       = aws_instance.host.id
}

output "image_registry" {
  description = "ECR prefix for the images (IMAGE_REGISTRY in Compose)."
  value       = "${local.registry_host}/${local.name}"
}

output "releases_bucket" {
  description = "Bucket that receives a release bundle per deployment."
  value       = aws_s3_bucket.releases.id
}

output "log_group" {
  description = "CloudWatch log group with the logs of every container."
  value       = aws_cloudwatch_log_group.app.name
}
