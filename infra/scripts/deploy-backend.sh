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

echo "Login ECR ($REGISTRY)..."
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY"

echo "Build backend (Spring Boot)..."
docker build -t "${ECR_URL}:${IMAGE_TAG}" "$ROOT/api"

echo "Push ${ECR_URL}:${IMAGE_TAG}..."
docker push "${ECR_URL}:${IMAGE_TAG}"
