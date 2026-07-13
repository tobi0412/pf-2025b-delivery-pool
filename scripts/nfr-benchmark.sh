#!/usr/bin/env bash
# Benchmark RNF: latencia API, optimizador, RPS → documentacion/nfr-metricas-reporte.md
#
# Uso:
#   ./scripts/nfr-benchmark.sh
#   API_BASE_URL=https://tu-alb.example.com ./scripts/nfr-benchmark.sh

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPORT="$ROOT/documentacion/nfr-metricas-reporte.md"
RAW_LOG="$ROOT/api/target/nfr-benchmark.log"
mkdir -p "$(dirname "$REPORT")" "$(dirname "$RAW_LOG")"

cd "$ROOT/api"

NFR_TESTS="NfrPlanningBenchmarkTest,NfrApiHttpBenchmarkTest,NfrPlanningAssignmentBenchmarkTest"

echo "== Ejecutando benchmarks JUnit ($NFR_TESTS) =="
mvn -q test -Dtest="$NFR_TESTS" 2>&1 | tee "$RAW_LOG" | grep '^NFR_' || true

if [[ -n "${API_BASE_URL:-}" ]]; then
  echo ""
  echo "== Benchmark HTTP externo ($API_BASE_URL) =="
  HEALTH_URL="${API_BASE_URL%/}/health"
  if ! curl -sf -o /dev/null "$HEALTH_URL" 2>/dev/null; then
    HEALTH_URL="${API_BASE_URL%/}/"
  fi

  if command -v hey >/dev/null 2>&1; then
    hey -n 100 -c 10 -m GET "$HEALTH_URL" 2>&1 | tee -a "$RAW_LOG" || true
    avg=$(grep -E '^\s+Average:' "$RAW_LOG" | tail -1 | awk '{print $2}' | tr -d 's' || echo "0")
    p95=$(grep -E '^\s+95%' "$RAW_LOG" | tail -1 | awk '{print $2}' | tr -d 's' || echo "0")
    rps=$(grep -E 'Requests/sec:' "$RAW_LOG" | tail -1 | awk '{print $2}' || echo "0")
    {
      echo "NFR_SECTION Latencia_API_deploy_externo"
      echo "NFR_NOTE entorno=deploy URL=$HEALTH_URL tool=hey"
      echo "NFR_METRIC category=api_deploy scenario=hey endpoint=/health metric=avg_ms value=${avg} unit=ms"
      echo "NFR_METRIC category=api_deploy scenario=hey endpoint=/health metric=p95_ms value=${p95} unit=ms"
      echo "NFR_METRIC category=api_deploy scenario=hey endpoint=/health metric=rps value=${rps} unit=req_per_s"
    } >> "$RAW_LOG"
  else
    echo "NFR_NOTE hey_no_instalado instalar_hey_para_RPS_en_deploy" >> "$RAW_LOG"
    total=0
    for _ in $(seq 1 50); do
      t=$(curl -sf -o /dev/null -w '%{time_total}' "$HEALTH_URL" 2>/dev/null || echo "0")
      total=$(awk -v a="$total" -v b="$t" 'BEGIN{print a+b}')
    done
    avg=$(awk -v t="$total" 'BEGIN{printf "%.3f", (t/50)*1000}')
    {
      echo "NFR_SECTION Latencia_API_deploy_externo"
      echo "NFR_NOTE entorno=deploy URL=$HEALTH_URL tool=curl"
      echo "NFR_METRIC category=api_deploy scenario=curl endpoint=/health metric=avg_ms value=${avg} unit=ms"
    } >> "$RAW_LOG"
  fi
fi

chmod +x "$ROOT/scripts/generate-nfr-report.py"
python3 "$ROOT/scripts/generate-nfr-report.py" "$RAW_LOG" "$REPORT"

echo ""
echo "Listo: $REPORT"
