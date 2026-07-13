#!/usr/bin/env bash
# Simulación comparativa: pool vs dedicado (R=B) + algoritmos (B=5, R=2) → documentacion/simulacion-resultados.md

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPORT="$ROOT/documentacion/simulacion-resultados.md"
RAW_LOG="$ROOT/api/target/planning-sim.log"
mkdir -p "$(dirname "$REPORT")" "$(dirname "$RAW_LOG")"

cd "$ROOT/api"

TESTS="PlanningDaySimulatorTest,PlanningComparisonBenchmarkTest"

echo "== Simulador de día operativo =="
mvn -q test -Dtest="$TESTS" 2>&1 | tee "$RAW_LOG" | grep '^SIM_' || true

chmod +x "$ROOT/scripts/generate-sim-report.py"
python3 "$ROOT/scripts/generate-sim-report.py" "$RAW_LOG" "$REPORT"

echo ""
echo "Listo: $REPORT"
