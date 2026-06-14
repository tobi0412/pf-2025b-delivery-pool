#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT/coverage"
mkdir -p "$OUT_DIR"

BACKEND_LINES="N/A"
BACKEND_INSTRUCTIONS="N/A"
WEB_LINES="N/A"
MOBILE_LINES="N/A"
BACKEND_OK=false
WEB_OK=false
MOBILE_OK=false

echo "==> Backend (JaCoCo)"
if (cd "$ROOT/api" && mvn -q verify); then
  BACKEND_OK=true
  if [[ -f "$ROOT/api/target/site/jacoco/jacoco.csv" ]]; then
    read -r BACKEND_LINES BACKEND_INSTRUCTIONS < <(python3 - <<PY
import csv
from pathlib import Path
rows = list(csv.DictReader(Path("$ROOT/api/target/site/jacoco/jacoco.csv").open()))
lc = sum(int(r["LINE_COVERED"]) for r in rows)
lm = sum(int(r["LINE_MISSED"]) for r in rows)
ic = sum(int(r["INSTRUCTION_COVERED"]) for r in rows)
im = sum(int(r["INSTRUCTION_MISSED"]) for r in rows)
lp = lc / (lc + lm) * 100 if lc + lm else 0
ip = ic / (ic + im) * 100 if ic + im else 0
print(f"{lp:.1f} {ip:.1f}")
PY
)
  fi
else
  echo "WARN: backend verify failed"
fi

echo "==> Web (Vitest)"
if (cd "$ROOT/web" && npm run test:coverage); then
  WEB_OK=true
  if [[ -f "$ROOT/web/coverage/coverage-summary.json" ]]; then
    WEB_LINES=$(python3 -c "import json; d=json.load(open('$ROOT/web/coverage/coverage-summary.json')); print(f\"{d['total']['lines']['pct']:.1f}\")")
  fi
else
  echo "WARN: web coverage failed"
fi

echo "==> Mobile (Jest)"
if (cd "$ROOT/mobile" && npm run test:coverage); then
  MOBILE_OK=true
  if [[ -f "$ROOT/mobile/coverage/coverage-summary.json" ]]; then
    MOBILE_LINES=$(python3 -c "import json; d=json.load(open('$ROOT/mobile/coverage/coverage-summary.json')); print(f\"{d['total']['lines']['pct']:.1f}\")")
  fi
else
  echo "WARN: mobile coverage failed"
fi

GENERATED_AT="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

cat > "$OUT_DIR/summary.json" <<EOF
{
  "generated_at": "$GENERATED_AT",
  "backend": {
    "ok": $BACKEND_OK,
    "lines_pct": $BACKEND_LINES,
    "instructions_pct": $BACKEND_INSTRUCTIONS,
    "report_html": "api/target/site/jacoco/index.html"
  },
  "web": {
    "ok": $WEB_OK,
    "lines_pct": $WEB_LINES,
    "report_html": "web/coverage/index.html"
  },
  "mobile": {
    "ok": $MOBILE_OK,
    "lines_pct": $MOBILE_LINES,
    "report_html": "mobile/coverage/lcov-report/index.html"
  }
}
EOF

cat > "$OUT_DIR/report.md" <<EOF
# Reporte de cobertura — DeliveryPool

Generado: $GENERATED_AT

| Capa | Líneas | Instrucciones | Estado |
|------|-------:|--------------:|--------|
| Backend (JaCoCo) | ${BACKEND_LINES}% | ${BACKEND_INSTRUCTIONS}% | $([ "$BACKEND_OK" = true ] && echo OK || echo FALLÓ) |
| Web (Vitest) | ${WEB_LINES}% | — | $([ "$WEB_OK" = true ] && echo OK || echo FALLÓ) |
| Mobile (Jest) | ${MOBILE_LINES}% | — | $([ "$MOBILE_OK" = true ] && echo OK || echo FALLÓ) |

## Reportes HTML

- Backend: \`api/target/site/jacoco/index.html\`
- Web: \`web/coverage/index.html\`
- Mobile: \`mobile/coverage/lcov-report/index.html\`

## Reproducir

\`\`\`bash
./scripts/coverage-report.sh
\`\`\`

## Texto sugerido para informe

Las pruebas automatizadas alcanzaron una cobertura del **${BACKEND_LINES}%** sobre el backend, **${WEB_LINES}%** sobre la aplicación web y **${MOBILE_LINES}%** sobre la aplicación móvil (métrica: líneas), verificándose mediante JaCoCo, Vitest y Jest integrados al proceso de construcción (\`mvn verify\`, \`npm run test:coverage\`).
EOF

echo ""
echo "Reporte generado en $OUT_DIR/report.md"
cat "$OUT_DIR/report.md"
