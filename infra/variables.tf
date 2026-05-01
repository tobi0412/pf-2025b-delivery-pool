variable "aws_region" {
  type        = string
  description = "Región AWS para ECR/ECS/ALB"
  default     = "us-east-1"
}

variable "project_name" {
  type    = string
  default = "deliverypool"
}

variable "supabase_url" {
  type        = string
  description = "URL del proyecto Supabase (pública)"
  default     = ""
}

variable "supabase_anon_key" {
  type        = string
  description = "Clave anónima Supabase"
  default     = ""
  sensitive   = true
}

variable "supabase_service_role_key" {
  type        = string
  description = "Service role Supabase (solo ECS, sensible)"
  default     = ""
  sensitive   = true
}

variable "database_url" {
  type        = string
  description = "JDBC o connection string PostgreSQL (Supabase)"
  default     = ""
  sensitive   = true
}

variable "database_username" {
  type        = string
  description = "Usuario de PostgreSQL (Supabase)"
  default     = "postgres"
}

variable "database_password" {
  type        = string
  description = "Contraseña de PostgreSQL (Supabase)"
  default     = ""
  sensitive   = true
}

variable "supabase_jwt_secret" {
  type        = string
  description = "Secreto JWT de Supabase para validación en backend"
  default     = ""
  sensitive   = true
}

variable "cors_allowed_origins" {
  type        = string
  description = "Orígenes CORS permitidos (coma separados)"
  default     = "*"
}
