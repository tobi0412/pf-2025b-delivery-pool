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

```bash
cd infra
terraform init
terraform plan
terraform apply
```

Notas:

- El provider de Supabase también acepta `SUPABASE_ACCESS_TOKEN` por variable de entorno.
- En `terraform.tfvars.example` hay ejemplos para ambos modos.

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

### Desplegar imagen del panel

Tras `terraform apply`:

```bash
chmod +x infra/scripts/deploy-web.sh
./infra/scripts/deploy-web.sh
```

El script construye `web/Dockerfile` (Next `output: standalone`), hace push a ECR y fuerza redeploy del servicio web.

Outputs útiles:

- `terraform output web_public_url` — URL del panel (mismo ALB que la API)
- `terraform output api_public_base_url` — base para llamadas `/api/**`
- `terraform output web_ecr_repository_url`

En **Supabase → Authentication → URL Configuration**, configurá la redirect URL a  
`<web_public_url>/auth/callback` (ej. `http://<alb-dns>/auth/callback`).

La API en el browser usa el mismo host del ALB (`RUNTIME_API_BASE_URL` inyectado en el layout).
