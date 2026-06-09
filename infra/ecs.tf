resource "aws_ecs_cluster" "main" {
  name = "${local.name_prefix}-cluster"
}

resource "aws_cloudwatch_log_group" "backend" {
  name              = "/ecs/${local.name_prefix}-backend"
  retention_in_days = 7
}

locals {
  backend_environment = concat(
    [
      { name = "SPRING_PROFILES_ACTIVE", value = "prod" },
      { name = "SPRING_DATASOURCE_URL", value = local.database_url_effective },
      { name = "SPRING_DATASOURCE_USERNAME", value = var.database_username },
      { name = "SPRING_DATASOURCE_PASSWORD", value = var.database_password },
      { name = "SPRING_JPA_HIBERNATE_DDL_AUTO", value = var.backend_ddl_auto },
      { name = "OPERATIONAL_TIMEZONE", value = "America/Argentina/Buenos_Aires" },
      { name = "SUPABASE_URL", value = local.supabase_url_effective },
      { name = "APP_SECURITY_SUPABASE_URL", value = local.supabase_url_effective },
      { name = "SUPABASE_ANON_KEY", value = local.supabase_anon_key_effective },
      { name = "SUPABASE_SERVICE_ROLE_KEY", value = local.supabase_service_role_key_effective },
      { name = "CORS_ALLOWED_ORIGINS", value = var.cors_allowed_origins },
      { name = "AWS_REGION", value = var.aws_region },
      { name = "CASH_COMPENSATION_STORAGE", value = "s3" },
      { name = "CASH_COMPENSATION_S3_BUCKET", value = aws_s3_bucket.cash_compensation_proofs.id },
    ],
    var.supabase_jwt_secret != "" ? [{ name = "APP_SECURITY_SUPABASE_JWT_SECRET", value = var.supabase_jwt_secret }] : []
  )
}

resource "aws_ecs_task_definition" "backend" {
  family                   = "${local.name_prefix}-backend"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = local.ecs_execution_role_arn
  task_role_arn            = local.ecs_task_role_arn

  container_definitions = jsonencode([
    {
      name  = "backend"
      image = "${aws_ecr_repository.backend.repository_url}:latest"
      portMappings = [{
        containerPort = 8080
        hostPort      = 8080
        protocol      = "tcp"
      }]
      environment = local.backend_environment
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.backend.name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "backend" {
  name            = "${local.name_prefix}-backend"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.backend.arn
  desired_count   = var.backend_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = data.aws_subnets.default.ids
    security_groups  = [aws_security_group.ecs_tasks.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.backend.arn
    container_name   = "backend"
    container_port   = 8080
  }

  depends_on = [
    aws_lb_listener.http,
    null_resource.push_docker_images,
  ]
}
