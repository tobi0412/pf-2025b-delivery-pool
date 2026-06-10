#!/usr/bin/env bash
# Invocado por Terraform: construye y pushea imágenes a ECR.
set -euo pipefail

if ! docker info >/dev/null 2>&1; then
  echo "ERROR: Docker no está corriendo. Abrí Docker Desktop y volvé a ejecutar 'terraform apply'." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

"$SCRIPT_DIR/deploy-backend.sh"

if [[ "${ENABLE_WEB_FRONTEND:-true}" == "true" ]]; then
  IMAGE_TAG="${WEB_IMAGE_TAG:-latest}" "$SCRIPT_DIR/deploy-web.sh" --push-only
fi
