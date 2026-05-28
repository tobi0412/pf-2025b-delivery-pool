locals {
  supabase_should_provision = var.supabase_provision && var.supabase_project_ref == ""

  # Si se crea el proyecto, usar nombre explícito o derivarlo del project_name.
  supabase_project_name_effective = var.supabase_project_name != "" ? var.supabase_project_name : "${var.project_name}-supabase"
}

resource "supabase_project" "main" {
  count = local.supabase_should_provision ? 1 : 0

  organization_id         = var.supabase_organization_id
  name                    = local.supabase_project_name_effective
  database_password       = var.database_password
  region                  = var.supabase_region
  instance_size           = var.supabase_instance_size
  legacy_api_keys_enabled = var.supabase_legacy_api_keys_enabled

  lifecycle {
    ignore_changes = [database_password]
  }
}

locals {
  supabase_project_ref_effective = var.supabase_project_ref != "" ? var.supabase_project_ref : try(supabase_project.main[0].id, "")
}

data "supabase_apikeys" "main" {
  count = var.supabase_provision ? 1 : 0

  project_ref = local.supabase_project_ref_effective
}

data "supabase_pooler" "main" {
  count = var.supabase_provision ? 1 : 0

  project_ref = local.supabase_project_ref_effective
}

locals {
  supabase_url_effective = var.supabase_provision ? "https://${local.supabase_project_ref_effective}.supabase.co" : var.supabase_url

  supabase_anon_key_effective         = var.supabase_provision ? data.supabase_apikeys.main[0].anon_key : var.supabase_anon_key
  supabase_service_role_key_effective = var.supabase_provision ? data.supabase_apikeys.main[0].service_role_key : var.supabase_service_role_key

  # El data source devuelve URLs estilo `postgresql://...` para distintos modos.
  # Construimos un JDBC sin credenciales (Spring usa username/password aparte).
  pooler_tx_url = var.supabase_provision ? data.supabase_pooler.main[0].url["transaction"] : ""

  pooler_tx_parts    = var.supabase_provision ? regex("^[a-zA-Z0-9+.-]+://(?:[^@/]+@)?([^/?#]+)(/[^?#]+)?", local.pooler_tx_url) : ["", ""]
  pooler_tx_hostport = var.supabase_provision ? local.pooler_tx_parts[0] : ""
  pooler_tx_dbpath   = var.supabase_provision ? (local.pooler_tx_parts[1] != "" ? local.pooler_tx_parts[1] : "/postgres") : ""

  database_url_effective = var.supabase_provision ? "jdbc:postgresql://${local.pooler_tx_hostport}${local.pooler_tx_dbpath}?sslmode=require" : var.database_url
}
