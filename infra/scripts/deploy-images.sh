#!/usr/bin/env bash
# Invocado por Terraform: construye y pushea imágenes a ECR.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

"$SCRIPT_DIR/deploy-backend.sh"

if [[ "${ENABLE_WEB_FRONTEND:-true}" == "true" ]]; then
  IMAGE_TAG="${WEB_IMAGE_TAG:-latest}" "$SCRIPT_DIR/deploy-web.sh" --push-only
fi
