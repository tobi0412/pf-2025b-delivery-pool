#!/usr/bin/env bash
# Build y push de la imagen del backend Spring Boot a ECR.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
INFRA="$(cd "$(dirname "$0")/.." && pwd)"

cd "$INFRA"
ECR_URL="$(terraform output -raw ecr_repository_url)"
AWS_REGION="$(terraform output -raw aws_region)"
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

echo "Build backend (Spring Boot)..."
docker build -t "${ECR_URL}:${IMAGE_TAG}" "$ROOT/api"

echo "Push ${ECR_URL}:${IMAGE_TAG}..."
docker push "${ECR_URL}:${IMAGE_TAG}"
