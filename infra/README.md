# Infra (Terraform)

Esta carpeta despliega el **backend** y el **panel web** en AWS (ECS Fargate + ALB + ECR) y soporta **Supabase automático** vía Terraform provider.

## Supabase: manual vs automático

### Opción A — Automático (recomendado para CI/CD)

Terraform puede **crear** un proyecto Supabase o **linkear** uno existente y obtener:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`
- pooler URLs → `SPRING_DATASOURCE_URL` (JDBC)

Variables requeridas:

- `supabase_provision=true`
- `supabase_access_token` (Organization Settings → Access Tokens)
- Si se crea el proyecto: `supabase_organization_id` (organization slug), `database_password`
- Si se linkea un proyecto existente: `supabase_project_ref`

### Opción B — Manual (compat)

Dejá `supabase_provision=false` y completá en `terraform.tfvars`:

- `supabase_url`, `supabase_anon_key`, `supabase_service_role_key`
- `database_url`, `database_password`

## Uso rápido

Requisitos en la máquina donde corrés apply: **Terraform**, **Docker**, **AWS CLI** y credenciales del lab/cuenta.

```bash
cd infra
terraform init
terraform apply
```

Un solo `apply` con `deploy_docker_images=true` (default) y `backend_desired_count` / `web_desired_count` ≥ 1:

1. Crea/actualiza la infra AWS
2. Construye y pushea las imágenes backend + web a ECR
3. Levanta los servicios ECS y espera a que queden estables (el ALB deja de devolver 503)

Al terminar, usá `terraform output web_public_url`.

Notas:

- El provider de Supabase también acepta `SUPABASE_ACCESS_TOKEN` por variable de entorno.
- En `terraform.tfvars.example` hay ejemplos para ambos modos.
- Para CI que solo valide HCL sin Docker: `deploy_docker_images = false`.

### AWS Academy Learner Lab (sin IAM)

En el lab de Vocareum el rol de estudiante **no puede** ejecutar `iam:CreateRole`. Si `terraform apply` falla con `AccessDenied` al crear `deliverypool-ecs-exec` / `deliverypool-ecs-task`, configurá en `terraform.tfvars`:

```hcl
create_iam_roles       = false
ecs_execution_role_arn = "arn:aws:iam::<account-id>:role/LabRole"
ecs_task_role_arn      = "arn:aws:iam::<account-id>:role/LabRole"
```

Reemplazá `<account-id>` por el de tu sesión (visible en el error de Terraform o en la consola). En el lab suele bastar **LabRole** para ambos ARNs.

Luego volvé a correr `terraform apply`: Terraform retoma solo los recursos pendientes (task definitions y servicios ECS).

**Limitación:** con roles externos no se adjunta la policy S3 del task role; LabRole ya trae permisos amplios en el lab. En producción dejá `create_iam_roles = true` (default).

## CI/CD (GitHub Actions)

Hay un workflow base en `.github/workflows/infra-terraform.yml` que corre `plan` en PRs/push a `main` y permite `apply` manual (workflow_dispatch).

Secrets esperados:

- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`
- `SUPABASE_ACCESS_TOKEN` (si `supabase_provision=true`)

## Storage — comprobantes compensación diaria (spec 022)

Terraform crea un bucket S3 **privado** con cifrado y versioning:

- Recurso: `infra/s3.tf` → `${project_name}-cash-compensation-proofs-{account_id}`
- IAM: el task role de ECS tiene `GetObject` / `PutObject` / `ListBucket` sobre ese bucket
- **VPC Gateway Endpoint** (`infra/vpc_endpoints.tf`): enruta el tráfico S3 desde la VPC por la red interna de AWS (sin depender de salida a Internet para el bucket)
- Variables inyectadas en ECS: `CASH_COMPENSATION_STORAGE=s3`, `CASH_COMPENSATION_S3_BUCKET`, `AWS_REGION`

Outputs: `terraform output cash_compensation_proofs_bucket`, `terraform output s3_vpc_endpoint_id`

Desarrollo local: `CASH_COMPENSATION_STORAGE=local` (filesystem en temp).

## Panel web (Next.js en ECS)

Con `enable_web_frontend = true` (default), Terraform crea:

- Repositorio **ECR** `${project_name}-web`
- Servicio **ECS Fargate** en las **mismas subnets** que el backend
- Reglas en el **ALB** (mismo DNS, puerto 80):
  - `/api/register-commerce` → contenedor web (ruta Next)
  - `/api/*` → backend Spring
  - `/health` → backend
  - resto (`/`, `/login`, `/pools/…`) → panel web

Variables opcionales en `terraform.tfvars`: `web_geoapify_api_key`, `web_site_url`, `web_default_pool_id`.

### Actualizar solo imágenes (sin cambiar infra)

Si ya aplicaste Terraform y solo cambiaste código:

```bash
chmod +x infra/scripts/deploy-backend.sh infra/scripts/deploy-web.sh
./infra/scripts/deploy-backend.sh
./infra/scripts/deploy-web.sh
```

O volvé a correr `terraform apply` (reconstruye si cambió `Dockerfile`, `pom.xml` o `package.json`).

Outputs útiles:

- `terraform output web_public_url` — URL del panel (mismo ALB que la API)
- `terraform output api_public_base_url` — base para llamadas `/api/**`
- `terraform output web_ecr_repository_url`

En **Supabase → Authentication → URL Configuration**, configurá la redirect URL a  
`<web_public_url>/auth/callback` (ej. `http://<alb-dns>/auth/callback`).

La API en el browser usa el mismo host del ALB (`RUNTIME_API_BASE_URL` inyectado en el layout).
