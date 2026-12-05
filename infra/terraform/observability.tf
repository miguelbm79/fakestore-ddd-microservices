# Container logs (JSON from pino and nginx) go to CloudWatch through Docker's awslogs driver:
# one log stream per container, searchable with CloudWatch Logs Insights by request id.
resource "aws_cloudwatch_log_group" "app" {
  name              = "/${local.name}/app"
  retention_in_days = var.log_retention_days
}

# Cost guardrail: email when real spending (before credits) approaches the monthly budget.
resource "aws_budgets_budget" "monthly" {
  name         = "${local.name}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_types {
    include_credit = false # credits would hide the real spending
    include_refund = false
  }

  dynamic "notification" {
    for_each = var.alert_email == "" ? {} : {
      ACTUAL     = 80
      FORECASTED = 100
    }

    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = notification.key
      subscriber_email_addresses = [var.alert_email]
    }
  }
}
