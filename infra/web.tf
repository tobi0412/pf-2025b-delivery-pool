# Panel web Next.js en ECS Fargate (misma VPC/subnets que el backend).
# El ALB enruta /api/* (salvo excepciones) al backend y el resto al frontend.

locals {
  api_public_base_url = "http://${aws_lb.main.dns_name}"
  web_public_base_url = var.web_site_url != "" ? var.web_site_url : "http://${aws_lb.main.dns_name}"
  web_environment = concat(
    [
      { name = "PORT", value = "3000" },
      { name = "HOSTNAME", value = "0.0.0.0" },
      { name = "RUNTIME_API_BASE_URL", value = local.api_public_base_url },
      { name = "NEXT_PUBLIC_API_URL", value = local.api_public_base_url },
      { name = "NEXT_PUBLIC_SUPABASE_URL", value = local.supabase_url_effective },
      { name = "NEXT_PUBLIC_SUPABASE_ANON_KEY", value = local.supabase_anon_key_effective },
      { name = "NEXT_PUBLIC_AUTH_REDIRECT_URL", value = "${local.web_public_base_url}/auth/callback" },
      { name = "NEXT_PUBLIC_DEFAULT_POOL_ID", value = tostring(var.web_default_pool_id) },
    ],
    var.web_geoapify_api_key != "" ? [{ name = "NEXT_PUBLIC_GEOAPIFY_API_KEY", value = var.web_geoapify_api_key }] : [],
    var.web_site_url != "" ? [{ name = "NEXT_PUBLIC_SITE_URL", value = var.web_site_url }] : [],
  )
}

resource "aws_ecr_repository" "web" {
  count                = var.enable_web_frontend ? 1 : 0
  name                 = "${local.name_prefix}-web"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_cloudwatch_log_group" "web" {
  count             = var.enable_web_frontend ? 1 : 0
  name              = "/ecs/${local.name_prefix}-web"
  retention_in_days = 7
}

resource "aws_lb_target_group" "web" {
  count       = var.enable_web_frontend ? 1 : 0
  name        = "${local.name_prefix}-web-tg"
  port        = 3000
  protocol    = "HTTP"
  vpc_id      = data.aws_vpc.default.id
  target_type = "ip"

  health_check {
    path                = "/login"
    matcher             = "200"
    healthy_threshold   = 2
    unhealthy_threshold = 5
    interval            = 30
  }
}

resource "aws_lb_listener_rule" "api_register_commerce" {
  count        = var.enable_web_frontend ? 1 : 0
  listener_arn = aws_lb_listener.http.arn
  priority     = 5

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.web[0].arn
  }

  condition {
    path_pattern {
      values = ["/api/register-commerce", "/api/register-commerce/*"]
    }
  }
}

resource "aws_lb_listener_rule" "api_backend" {
  count        = var.enable_web_frontend ? 1 : 0
  listener_arn = aws_lb_listener.http.arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }

  condition {
    path_pattern {
      values = ["/api", "/api/*"]
    }
  }
}

resource "aws_lb_listener_rule" "health_backend" {
  count        = var.enable_web_frontend ? 1 : 0
  listener_arn = aws_lb_listener.http.arn
  priority     = 15

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }

  condition {
    path_pattern {
      values = ["/health", "/health/*"]
    }
  }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = var.enable_web_frontend ? "forward" : "forward"
    target_group_arn = var.enable_web_frontend ? aws_lb_target_group.web[0].arn : aws_lb_target_group.backend.arn
  }
}

resource "aws_ecs_task_definition" "web" {
  count                    = var.enable_web_frontend ? 1 : 0
  family                   = "${local.name_prefix}-web"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.web_cpu
  memory                   = var.web_memory
  execution_role_arn       = local.ecs_execution_role_arn
  task_role_arn            = local.ecs_task_role_arn

  container_definitions = jsonencode([
    {
      name  = "web"
      image = "${aws_ecr_repository.web[0].repository_url}:${var.web_image_tag}"
      portMappings = [{
        containerPort = 3000
        hostPort      = 3000
        protocol      = "tcp"
      }]
      environment = local.web_environment
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.web[0].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "web" {
  count           = var.enable_web_frontend ? 1 : 0
  name            = "${local.name_prefix}-web"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.web[0].arn
  desired_count   = var.web_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = data.aws_subnets.default.ids
    security_groups  = [aws_security_group.ecs_tasks.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.web[0].arn
    container_name   = "web"
    container_port   = 3000
  }

  depends_on = [
    aws_lb_listener.http,
    aws_lb_listener_rule.api_backend,
    aws_lb_listener_rule.api_register_commerce,
    aws_lb_listener_rule.health_backend,
    null_resource.push_docker_images,
  ]
}
