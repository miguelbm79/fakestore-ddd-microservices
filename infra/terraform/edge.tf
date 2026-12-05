# CloudFront is the public entry point: HTTPS with its free *.cloudfront.net certificate, HTTP/2
# and HTTP/3, edge caching for the hashed static files, and the only client the instance accepts.

data "aws_cloudfront_cache_policy" "caching_disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

# Every viewer header, cookie and query string except Host. With caching disabled, this also
# forwards the Authorization header that the API needs.
data "aws_cloudfront_origin_request_policy" "all_viewer_except_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

# nginx sends the app's own security headers; HTTPS exists only from here, so HSTS is added here.
resource "aws_cloudfront_response_headers_policy" "hsts" {
  name    = "${local.name}-hsts"
  comment = "Strict-Transport-Security for the store"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      preload                    = false
      override                   = true
    }
  }
}

locals {
  origin_id = "${local.name}-host"
}

resource "aws_cloudfront_distribution" "store" {
  enabled         = true
  comment         = "fakestore-ddd-microservices"
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = "PriceClass_100" # North America and Europe edges: the cheapest class

  origin {
    origin_id   = local.origin_id
    domain_name = aws_eip.host.public_dns

    custom_origin_config {
      http_port                = 8080
      https_port               = 443
      origin_protocol_policy   = "http-only" # see ADR 0023: no certificate for an EC2 hostname
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 30
      origin_keepalive_timeout = 5
    }
  }

  # The app and the API: never cached, every method allowed.
  default_cache_behavior {
    target_origin_id           = local.origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.hsts.id
    compress                   = true
  }

  # Hashed build output: cached at the edge for as long as nginx allows (one year, immutable).
  ordered_cache_behavior {
    path_pattern               = "/assets/*"
    target_origin_id           = local.origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.hsts.id
    compress                   = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
