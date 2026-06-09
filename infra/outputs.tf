output "aws_region" {
  value       = var.aws_region
  description = "Región AWS del despliegue"
}

output "ecr_repository_url" {
  value       = aws_ecr_repository.backend.repository_url
  description = "URL para docker push de la imagen backend"
}

output "alb_dns_name" {
  value       = aws_lb.main.dns_name
  description = "DNS público del balanceador (API HTTP)"
}

output "ecs_cluster_name" {
  value       = aws_ecs_cluster.main.name
  description = "Nombre del cluster ECS"
}

output "backend_ecs_service_name" {
  value       = aws_ecs_service.backend.name
  description = "Nombre del servicio ECS del backend API"
}

output "supabase_project_ref" {
  value       = local.supabase_project_ref_effective
  description = "Project ref de Supabase (creado o linkeado)"
}

output "supabase_url" {
  value       = local.supabase_url_effective
  description = "URL pública del proyecto Supabase"
}

output "supabase_anon_key" {
  value       = local.supabase_anon_key_effective
  description = "Anon key (publishable) de Supabase"
  sensitive   = true
}

output "supabase_service_role_key" {
  value       = local.supabase_service_role_key_effective
  description = "Service role key de Supabase (solo backend)"
  sensitive   = true
}

output "cash_compensation_proofs_bucket" {
  value       = aws_s3_bucket.cash_compensation_proofs.id
  description = "Bucket S3 privado para comprobantes de compensación diaria (spec 022)"
}

output "s3_vpc_endpoint_id" {
  value       = aws_vpc_endpoint.s3.id
  description = "VPC Gateway Endpoint para S3 (tráfico ECS → comprobantes sin Internet pública)"
}

output "database_url" {
  value       = local.database_url_effective
  description = "JDBC URL efectiva usada por ECS"
  sensitive   = true
}

output "api_public_base_url" {
  value       = "http://${aws_lb.main.dns_name}"
  description = "Base URL pública de la API (mismo host que el panel si enable_web_frontend=true)"
}

output "web_public_url" {
  value       = var.enable_web_frontend ? (var.web_site_url != "" ? var.web_site_url : "http://${aws_lb.main.dns_name}") : null
  description = "URL pública del panel web (ALB, puerto 80)"
}

output "web_ecr_repository_url" {
  value       = var.enable_web_frontend ? aws_ecr_repository.web[0].repository_url : null
  description = "ECR para push de la imagen del panel Next.js"
}

output "web_ecs_service_name" {
  value       = var.enable_web_frontend ? aws_ecs_service.web[0].name : null
  description = "Nombre del servicio ECS del panel web"
}
