data "aws_iam_policy_document" "ecs_task_assume" {
  count = var.create_iam_roles ? 1 : 0

  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ecs_execution" {
  count = var.create_iam_roles ? 1 : 0

  name               = "${local.name_prefix}-ecs-exec"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume[0].json
}

resource "aws_iam_role_policy_attachment" "ecs_execution_policy" {
  count = var.create_iam_roles ? 1 : 0

  role       = aws_iam_role.ecs_execution[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role" "ecs_task" {
  count = var.create_iam_roles ? 1 : 0

  name               = "${local.name_prefix}-ecs-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume[0].json
}

data "aws_iam_policy_document" "ecs_task_s3_proofs" {
  count = var.create_iam_roles ? 1 : 0

  statement {
    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:DeleteObject",
    ]
    resources = ["${aws_s3_bucket.cash_compensation_proofs.arn}/*"]
  }

  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.cash_compensation_proofs.arn]
  }
}

resource "aws_iam_role_policy" "ecs_task_s3_proofs" {
  count = var.create_iam_roles ? 1 : 0

  name   = "${local.name_prefix}-ecs-task-s3-proofs"
  role   = aws_iam_role.ecs_task[0].id
  policy = data.aws_iam_policy_document.ecs_task_s3_proofs[0].json
}

locals {
  ecs_execution_role_arn = var.create_iam_roles ? aws_iam_role.ecs_execution[0].arn : var.ecs_execution_role_arn
  ecs_task_role_arn      = var.create_iam_roles ? aws_iam_role.ecs_task[0].arn : var.ecs_task_role_arn
}
