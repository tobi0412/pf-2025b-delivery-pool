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

output "database_url" {
  value       = local.database_url_effective
  description = "JDBC URL efectiva usada por ECS"
  sensitive   = true
}
