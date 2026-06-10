locals {
  backend_image_trigger = sha256(join("|", [
    filesha256("${path.module}/../api/Dockerfile"),
    filesha256("${path.module}/../api/pom.xml"),
  ]))

  web_image_trigger = var.enable_web_frontend ? sha256(join("|", [
    filesha256("${path.module}/../web/Dockerfile"),
    filesha256("${path.module}/../web/package.json"),
    filesha256("${path.module}/../web/lib/api-base-url.ts"),
    filesha256("${path.module}/../web/lib/api-client.ts"),
    filesha256("${path.module}/../web/app/layout.tsx"),
    aws_ecr_repository.web[0].repository_url,
  ])) : "disabled"
}

resource "null_resource" "push_docker_images" {
  depends_on = [aws_ecr_repository.backend]

  triggers = {
    deploy  = tostring(var.deploy_docker_images)
    backend = local.backend_image_trigger
    web     = local.web_image_trigger
    tag     = var.web_image_tag
  }

  provisioner "local-exec" {
    command     = var.deploy_docker_images ? "chmod +x scripts/deploy-images.sh && ./scripts/deploy-images.sh" : "echo 'deploy_docker_images=false: omitiendo build/push'"
    working_dir = path.module

    environment = {
      ENABLE_WEB_FRONTEND = tostring(var.enable_web_frontend)
      WEB_IMAGE_TAG       = var.web_image_tag
      AWS_REGION          = var.aws_region
    }
  }
}

resource "null_resource" "ecs_rollout" {
  depends_on = [
    aws_ecs_service.backend,
    null_resource.push_docker_images,
    aws_ecs_service.web[0],
  ]

  triggers = {
    deploy       = tostring(var.deploy_docker_images)
    backend_task = aws_ecs_task_definition.backend.revision
    web_task     = var.enable_web_frontend ? aws_ecs_task_definition.web[0].revision : 0
    images       = null_resource.push_docker_images.id
    backend_desired = var.backend_desired_count
    web_desired     = var.web_desired_count
  }

  provisioner "local-exec" {
    command     = var.deploy_docker_images && (var.backend_desired_count > 0 || (var.enable_web_frontend && var.web_desired_count > 0)) ? "chmod +x scripts/rollout-services.sh && ./scripts/rollout-services.sh" : "echo 'omitiendo rollout ECS'"
    working_dir = path.module

    environment = {
      AWS_REGION            = var.aws_region
      BACKEND_DESIRED_COUNT = tostring(var.backend_desired_count)
      WEB_DESIRED_COUNT     = tostring(var.web_desired_count)
    }
  }
}
