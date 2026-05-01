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
