#!/usr/bin/env bash
# Fuerza redeploy ECS y espera a que los servicios queden estables (ALB deja de devolver 503).
set -euo pipefail

INFRA="$(cd "$(dirname "$0")/.." && pwd)"
cd "$INFRA"

AWS_REGION="$(terraform output -raw aws_region)"
CLUSTER="$(terraform output -raw ecs_cluster_name)"
SERVICES=()

if [[ "${BACKEND_DESIRED_COUNT:-0}" -gt 0 ]]; then
  SERVICES+=("$(terraform output -raw backend_ecs_service_name)")
fi

WEB_SERVICE="$(terraform output -raw web_ecs_service_name 2>/dev/null || true)"
if [[ -n "$WEB_SERVICE" && "${WEB_DESIRED_COUNT:-0}" -gt 0 ]]; then
  SERVICES+=("$WEB_SERVICE")
fi

if [[ ${#SERVICES[@]} -eq 0 ]]; then
  echo "No hay servicios ECS con desired_count > 0; omitiendo rollout."
  exit 0
fi

for SERVICE in "${SERVICES[@]}"; do
  echo "Forzar nuevo despliegue: $SERVICE"
  aws ecs update-service \
    --cluster "$CLUSTER" \
    --service "$SERVICE" \
    --force-new-deployment \
    --region "$AWS_REGION" >/dev/null
done

echo "Esperando servicios estables (puede tardar varios minutos)..."
aws ecs wait services-stable \
  --cluster "$CLUSTER" \
  --services "${SERVICES[@]}" \
  --region "$AWS_REGION"

echo "Servicios listos."
echo "Panel/API: $(terraform output -raw web_public_url 2>/dev/null || terraform output -raw api_public_base_url)"
