variable "aws_region" {
  type        = string
  description = "Región AWS para ECR/ECS/ALB"
  default     = "us-east-1"
}

variable "project_name" {
  type    = string
  default = "deliverypool"
}

variable "create_iam_roles" {
  type        = bool
  description = "Si false, reutiliza roles IAM existentes (necesario en AWS Academy Learner Lab, donde no se puede iam:CreateRole)."
  default     = true
}

variable "ecs_execution_role_arn" {
  type        = string
  description = "ARN del execution role de ECS Fargate. Obligatorio si create_iam_roles=false (en el lab suele ser LabRole)."
  default     = ""

  validation {
    condition     = var.create_iam_roles || length(trimspace(var.ecs_execution_role_arn)) > 0
    error_message = "Si create_iam_roles=false, definí ecs_execution_role_arn (ej. arn:aws:iam::<account>:role/LabRole)."
  }
}

variable "ecs_task_role_arn" {
  type        = string
  description = "ARN del task role de ECS Fargate. Obligatorio si create_iam_roles=false."
  default     = ""

  validation {
    condition     = var.create_iam_roles || length(trimspace(var.ecs_task_role_arn)) > 0
    error_message = "Si create_iam_roles=false, definí ecs_task_role_arn (ej. arn:aws:iam::<account>:role/LabRole)."
  }
}

variable "supabase_provision" {
  type        = bool
  description = "Si true, Terraform crea/gestiona el proyecto Supabase y llena keys/DB automáticamente."
  default     = false
}

variable "supabase_access_token" {
  type        = string
  description = "Access token de Supabase (Organization Settings → Access Tokens) para usar el provider."
  default     = ""
  sensitive   = true

  validation {
    condition     = var.supabase_provision == false || length(trimspace(var.supabase_access_token)) > 0
    error_message = "Si supabase_provision=true tenés que definir supabase_access_token."
  }
}

variable "supabase_endpoint" {
  type        = string
  description = "Endpoint del Management API de Supabase (dejar vacío para default)."
  default     = ""
}

variable "supabase_organization_id" {
  type        = string
  description = "Organization slug/ID (Supabase Dashboard → Organization settings) para crear el proyecto."
  default     = ""

  validation {
    condition     = var.supabase_provision == false || var.supabase_project_ref != "" || length(trimspace(var.supabase_organization_id)) > 0
    error_message = "Si supabase_provision=true y supabase_project_ref está vacío, tenés que definir supabase_organization_id para poder crear el proyecto."
  }
}

variable "supabase_project_ref" {
  type        = string
  description = "Project ref existente. Si está vacío y supabase_provision=true, se crea un proyecto nuevo."
  default     = ""
}

variable "supabase_project_name" {
  type        = string
  description = "Nombre del proyecto Supabase si se crea desde Terraform."
  default     = ""
}

variable "supabase_region" {
  type        = string
  description = "Región de Supabase para el proyecto (si se crea). Ej: us-east-1, sa-east-1."
  default     = "us-east-1"
}

variable "supabase_instance_size" {
  type        = string
  description = "Tamaño de instancia Supabase (si se crea). Ej: micro."
  default     = "micro"
}

variable "supabase_legacy_api_keys_enabled" {
  type        = bool
  description = "Habilita keys legacy anon/service_role (JWT). El código actual del repo espera estas keys."
  default     = true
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

  validation {
    condition     = var.supabase_provision == false || length(trimspace(var.database_password)) > 0
    error_message = "Si supabase_provision=true, tenés que definir database_password (se usa para crear el proyecto Supabase y para el acceso JDBC)."
  }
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

variable "enable_web_frontend" {
  type        = bool
  description = "Si true, despliega el panel Next.js en ECS Fargate detrás del mismo ALB."
  default     = true
}

variable "web_image_tag" {
  type        = string
  description = "Tag de imagen ECR para el panel web (build local/CI: latest)."
  default     = "latest"
}

variable "deploy_docker_images" {
  type        = bool
  description = "Si true, terraform apply construye/pushea imágenes Docker y espera a que ECS quede estable (requiere Docker y AWS CLI)."
  default     = true
}

variable "backend_desired_count" {
  type        = number
  description = "Réplicas del servicio ECS del backend API."
  default     = 1
}

variable "backend_ddl_auto" {
  type        = string
  description = "Valor de SPRING_JPA_HIBERNATE_DDL_AUTO. Usar update para bootstrap de una DB vacía; validate para producción."
  default     = "validate"

  validation {
    condition     = contains(["none", "validate", "update"], var.backend_ddl_auto)
    error_message = "backend_ddl_auto debe ser none, validate o update. No se permite create/create-drop en infra para no borrar datos."
  }
}

variable "web_desired_count" {
  type        = number
  description = "Réplicas del servicio ECS del panel web."
  default     = 1
}

variable "web_cpu" {
  type        = string
  description = "CPU Fargate para el panel web."
  default     = "256"
}

variable "web_memory" {
  type        = string
  description = "Memoria Fargate para el panel web."
  default     = "512"
}

variable "web_default_pool_id" {
  type        = number
  description = "Valor de NEXT_PUBLIC_DEFAULT_POOL_ID inyectado en el contenedor web."
  default     = 1
}

variable "web_geoapify_api_key" {
  type        = string
  description = "Clave Geoapify para el panel (opcional)."
  default     = ""
  sensitive   = true
}

variable "web_site_url" {
  type        = string
  description = "URL pública del panel (opcional). Si vacío, se usa http://<alb_dns>."
  default     = ""
}
