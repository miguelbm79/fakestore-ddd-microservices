# Private image registry. CI builds the images once (GHCR); the deploy workflow promotes the
# exact same arm64 image to ECR, where the instance pulls it with its own role (no credentials).
resource "aws_ecr_repository" "images" {
  for_each = toset(local.images)

  name                 = "${local.name}/${each.key}"
  image_tag_mutability = "IMMUTABLE" # a tag (the Git commit) always means the same image
  force_delete         = true        # `terraform destroy` removes the images too

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }
}

resource "aws_ecr_lifecycle_policy" "keep_recent" {
  for_each = aws_ecr_repository.images

  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the 10 most recent images (enough to roll back)"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}
