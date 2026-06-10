#!/usr/bin/env bash
# Build y push de la imagen del panel web a ECR. Requiere AWS CLI y Docker.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
INFRA="$(cd "$(dirname "$0")/.." && pwd)"

PUSH_ONLY=false
for arg in "$@"; do
  if [[ "$arg" == "--push-only" ]]; then
    PUSH_ONLY=true
  fi
done

cd "$INFRA"
ECR_URL="$(terraform output -raw web_ecr_repository_url 2>/dev/null || true)"
AWS_REGION="$(terraform output -raw aws_region 2>/dev/null || echo "${AWS_REGION:-us-east-1}")"

if [[ -z "$ECR_URL" ]]; then
  echo "Ejecutá 'terraform apply' en infra/ con enable_web_frontend=true primero." >&2
  exit 1
fi

IMAGE_TAG="${IMAGE_TAG:-latest}"
REGISTRY="${ECR_URL%%/*}"

if ! docker info >/dev/null 2>&1; then
  echo "ERROR: Docker no está corriendo. Abrí Docker Desktop." >&2
  exit 1
fi

if ! aws sts get-caller-identity --region "$AWS_REGION" >/dev/null 2>&1; then
  echo "ERROR: Credenciales AWS inválidas o sesión del lab vencida. Renová el Learner Lab y volvé a exportar las keys." >&2
  exit 1
fi

echo "Login ECR ($REGISTRY)..."
echo "Obteniendo token ECR (aws ecr get-login-password)..."
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY"
echo "Login ECR OK."

echo "Build web (Next.js standalone)..."
docker build -t "${ECR_URL}:${IMAGE_TAG}" "$ROOT/web"

echo "Push ${ECR_URL}:${IMAGE_TAG}..."
docker push "${ECR_URL}:${IMAGE_TAG}"

if [[ "$PUSH_ONLY" == "true" ]]; then
  exit 0
fi

CLUSTER="$(terraform output -raw ecs_cluster_name)"
SERVICE="$(terraform output -raw web_ecs_service_name)"

echo "Forzar nuevo despliegue ECS..."
aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" --force-new-deployment --region "$AWS_REGION" >/dev/null

echo "Listo. Panel: $(terraform output -raw web_public_url)"
