# Infra (Terraform)

Esta carpeta despliega el backend en AWS (ECS Fargate + ALB + ECR) y ahora también soporta **Supabase automático** vía Terraform provider.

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
