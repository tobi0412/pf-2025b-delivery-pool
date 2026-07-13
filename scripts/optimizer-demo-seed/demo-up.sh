#!/usr/bin/env bash
#
# Levanta el entorno completo para la demo de presentación.
#
# Uso:
#   ./scripts/optimizer-demo-seed/demo-up.sh          # todo (API + seed + web + dock + iOS)
#   ./scripts/optimizer-demo-seed/demo-up.sh --no-ios # sin Expo/simulador
#   ./scripts/optimizer-demo-seed/demo-up.sh --no-seed
#   ./scripts/optimizer-demo-seed/demo-up.sh seed   # re-seed (pausa API, libera conexiones)
#   ./scripts/optimizer-demo-seed/demo-up.sh stop
#   ./scripts/optimizer-demo-seed/demo-up.sh ios    # solo reinicia Expo + simulador
#   ./scripts/optimizer-demo-seed/demo-up.sh status
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
RUN_DIR="$ROOT/scripts/optimizer-demo-seed/.run"
LOG_DIR="$RUN_DIR/logs"
PID_FILE="$RUN_DIR/pids.env"

API_URL="${API_URL:-http://localhost:8080}"
WEB_HOST="${WEB_HOST:-0.0.0.0}"
WEB_PORT="${WEB_PORT:-3000}"
WEB_URL="${WEB_URL:-http://localhost:${WEB_PORT}}"
DOCK_HOST="${DOCK_HOST:-0.0.0.0}"
DOCK_URL="${DOCK_URL:-http://localhost:4178}"
DOCK_PORT="${DOCK_PORT:-4178}"

START_IOS=true
RUN_SEED=true

log() { printf '\n▶ %s\n' "$*"; }
warn() { printf '⚠️  %s\n' "$*" >&2; }
die() { printf '❌ %s\n' "$*" >&2; exit 1; }

mkdir -p "$LOG_DIR" "$RUN_DIR"

save_pid() {
  local name="$1" pid="$2"
  touch "$PID_FILE"
  # shellcheck disable=SC2148
  grep -v "^${name}=" "$PID_FILE" 2>/dev/null > "$PID_FILE.tmp" || true
  echo "${name}=${pid}" >> "$PID_FILE.tmp"
  mv "$PID_FILE.tmp" "$PID_FILE"
}

read_pid() {
  local name="$1"
  [[ -f "$PID_FILE" ]] || return 1
  local line
  line="$(grep "^${name}=" "$PID_FILE" 2>/dev/null | tail -1 || true)"
  [[ -n "$line" ]] || return 1
  echo "${line#*=}"
}

is_alive() {
  local pid="$1"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

wait_http() {
  local url="$1" label="$2" max="${3:-90}"
  local i=0
  while (( i < max )); do
    if curl -sf "$url" >/dev/null 2>&1; then
      log "$label listo"
      return 0
    fi
    sleep 2
    (( i += 2 )) || true
  done
  die "$label no respondió en ${max}s ($url)"
}

# Supabase pooler :5432 (session mode) ≈ 15 conexiones totales compartidas.
# Hikari default 15 satura el pool y el seed falla con EMAXCONNSESSION.
apply_demo_db_pool_limit() {
  export SPRING_DATASOURCE_HIKARI_MAX_POOL_SIZE="${SPRING_DATASOURCE_HIKARI_MAX_POOL_SIZE:-10}"
}

run_seed() {
  ensure_deps "$ROOT/scripts/optimizer-demo-seed"
  (cd "$ROOT/scripts/optimizer-demo-seed" && npm run seed) | tee "$LOG_DIR/seed.log"
}

start_api() {
  apply_demo_db_pool_limit
  (cd "$ROOT/api" && docker compose up -d --build)
  wait_http "$API_URL/health" "API" 120
}

stop_api() {
  (cd "$ROOT/api" && docker compose stop backend 2>/dev/null) || true
}

ensure_deps() {
  local dir="$1"
  if [[ ! -d "$dir/node_modules" ]]; then
    log "npm install en $(basename "$dir")"
    (cd "$dir" && npm install ${NPM_FLAGS:-})
  fi
}

ensure_web_env() {
  if [[ -f "$ROOT/web/.env.local" ]]; then
    log "Web env: web/.env.local"
    return 0
  fi
  if [[ -f "$ROOT/web/.env" ]]; then
    log "Web env: web/.env"
    return 0
  fi
  if grep -qE '^NEXT_PUBLIC_SUPABASE_URL=' "$ROOT/.env" 2>/dev/null; then
    log "Generando web/.env.local desde .env de la raíz"
    grep -E '^(NEXT_PUBLIC_|INTERNAL_COMMERCE_REGISTRATION_SECRET=)' "$ROOT/.env" \
      | grep -v '^#' >"$ROOT/web/.env.local"
    return 0
  fi
  if [[ -f "$ROOT/web/.env.example" ]]; then
    log "Generando web/.env desde web/.env.example"
    cp "$ROOT/web/.env.example" "$ROOT/web/.env"
    warn "Completá NEXT_PUBLIC_SUPABASE_ANON_KEY en web/.env"
    return 0
  fi
  die "Falta web/.env o web/.env.local (o NEXT_PUBLIC_* en .env de la raíz)"
}

ensure_mobile_env() {
  if [[ -f "$ROOT/mobile/.env" ]]; then
    log "Mobile env: mobile/.env"
    return 0
  fi
  if grep -qE '^EXPO_PUBLIC_SUPABASE_URL=' "$ROOT/.env" 2>/dev/null; then
    log "Generando mobile/.env desde .env de la raíz"
    grep -E '^EXPO_PUBLIC_' "$ROOT/.env" | grep -v '^#' >"$ROOT/mobile/.env"
    return 0
  fi
  if [[ -f "$ROOT/mobile/.env.example" ]]; then
    log "Generando mobile/.env desde mobile/.env.example"
    cp "$ROOT/mobile/.env.example" "$ROOT/mobile/.env"
    warn "Completá EXPO_PUBLIC_SUPABASE_ANON_KEY en mobile/.env"
    return 0
  fi
  die "Falta mobile/.env (o EXPO_PUBLIC_* en .env de la raíz)"
}

EXPO_PORT="${EXPO_PORT:-8081}"

kill_port() {
  local port="$1"
  local pids
  pids="$(lsof -ti:"$port" 2>/dev/null || true)"
  [[ -n "$pids" ]] || return 0
  kill -9 $pids 2>/dev/null || true
  sleep 1
}

stop_dock() {
  local pid
  pid="$(read_pid dock 2>/dev/null || true)"
  if [[ -n "$pid" ]] && is_alive "$pid"; then
    kill -9 "$pid" 2>/dev/null || true
    printf '  detenido dock (pid %s)\n' "$pid"
  fi
  kill_port "$DOCK_PORT"
  if [[ -f "$PID_FILE" ]]; then
    grep -v '^dock=' "$PID_FILE" >"$PID_FILE.tmp" 2>/dev/null || true
    mv "$PID_FILE.tmp" "$PID_FILE"
  fi
}

start_dock() {
  stop_dock
  log "Botonera dock"
  (cd "$ROOT/scripts/optimizer-demo-seed/dock" && node server.mjs) >>"$LOG_DIR/dock.log" 2>&1 &
  save_pid dock $!
  wait_http "$DOCK_URL/api/status" "Dock" 30
  wait_http "$DOCK_URL/layout" "Dock layout" 15
}

stop_mobile_stack() {
  local pid
  pid="$(read_pid mobile 2>/dev/null || true)"
  if [[ -n "$pid" ]] && is_alive "$pid"; then
    kill -9 "$pid" 2>/dev/null || true
    printf '  detenido mobile (pid %s)\n' "$pid"
  fi
  pkill -f "expo start" 2>/dev/null || true
  pkill -f "metro.*8081" 2>/dev/null || true
  if kill_port "$EXPO_PORT"; then
    printf '  liberado puerto %s (Metro/Expo)\n' "$EXPO_PORT"
  fi
  if [[ -f "$PID_FILE" ]]; then
    grep -v '^mobile=' "$PID_FILE" >"$PID_FILE.tmp" 2>/dev/null || true
    mv "$PID_FILE.tmp" "$PID_FILE"
  fi
}

start_ios() {
  if [[ "$(uname -s)" != "Darwin" ]]; then
    warn "iOS simulator solo en macOS"
    return 0
  fi
  ensure_deps "$ROOT/mobile"
  stop_mobile_stack
  open -a Simulator >/dev/null 2>&1 || true
  log "Expo → Simulador iOS (puerto $EXPO_PORT)"
  (
    cd "$ROOT/mobile"
    export EXPO_NO_TELEMETRY=1
    export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-http://127.0.0.1:8080}"
    # Sin CI=1: en CI Expo no abre el simulador.
    npx expo start --ios --port "$EXPO_PORT" </dev/null
  ) >>"$LOG_DIR/mobile.log" 2>&1 &
  save_pid mobile $!
  warn "Expo tarda ~1–2 min. Log: $LOG_DIR/mobile.log"
  warn "Si no abre: ./scripts/optimizer-demo-seed/demo-up.sh ios"
}

cmd_stop() {
  log "Deteniendo procesos de la demo"
  stop_mobile_stack
  stop_dock
  if [[ -f "$PID_FILE" ]]; then
    while IFS='=' read -r name pid; do
      [[ -n "$pid" ]] || continue
      [[ "$name" == "mobile" ]] && continue
      [[ "$name" == "dock" ]] && continue
      if is_alive "$pid"; then
        kill "$pid" 2>/dev/null || true
        printf '  detenido %s (pid %s)\n' "$name" "$pid"
      fi
    done < "$PID_FILE"
    rm -f "$PID_FILE"
  fi
  log "Listo. La API en Docker sigue corriendo (docker compose down en api/ si querés apagarla)."
}

cmd_status() {
  printf 'Estado demo optimizador\n'
  printf '  API:  %s\n' "$(curl -sf "$API_URL/health" >/dev/null && echo OK || echo caída)"
  printf '  Web:  %s\n' "$(curl -sf "$WEB_URL" >/dev/null && echo OK || echo caída)"
  printf '  Dock: %s\n' "$(curl -sf "$DOCK_URL/api/status" >/dev/null && echo OK || echo caída)"
  printf '  Metro: %s\n' "$(lsof -ti:"$EXPO_PORT" >/dev/null 2>&1 && echo "puerto $EXPO_PORT en uso" || echo libre)"
  if [[ -f "$PID_FILE" ]]; then
    while IFS='=' read -r name pid; do
      printf '  %-8s pid %-6s %s\n' "$name" "$pid" "$(is_alive "$pid" && echo running || echo stopped)"
    done < "$PID_FILE"
  fi
}

cmd_seed() {
  [[ -f "$ROOT/.env" ]] || die "Falta $ROOT/.env (copiá .env.example y completá Supabase)"
  mkdir -p "$LOG_DIR" "$RUN_DIR"
  log "Re-seed (pausando API para liberar conexiones Supabase)"
  stop_api
  run_seed
  log "Reiniciando API"
  start_api
}

cmd_start() {
  [[ -f "$ROOT/.env" ]] || die "Falta $ROOT/.env (copiá .env.example y completá Supabase)"

  if ! grep -q '^SPRING_DATASOURCE_URL=' "$ROOT/.env" 2>/dev/null; then
    die "SPRING_DATASOURCE_URL no está en .env"
  fi

  ensure_web_env
  ensure_mobile_env

  if $RUN_SEED; then
    log "1/5 Seed optimizador (API pausada — libera conexiones del pooler Supabase :5432)"
    stop_api
    run_seed
  else
    log "1/5 Seed omitido (--no-seed)"
  fi

  log "2/5 API (Docker)"
  start_api

  log "3/5 Panel web"
  ensure_deps "$ROOT/web"
  if ! is_alive "$(read_pid web 2>/dev/null || true)"; then
    (cd "$ROOT/web" && npm run dev -- -H "$WEB_HOST" -p "$WEB_PORT") >>"$LOG_DIR/web.log" 2>&1 &
    save_pid web $!
  fi
  wait_http "$WEB_URL" "Web" 90

  log "4/5 Botonera dock"
  start_dock

  if $START_IOS; then
    log "5/5 App mobile (Expo → Simulador iOS)"
    start_ios
  else
    log "5/5 Mobile omitido (--no-ios)"
  fi

  cat <<EOF

✅ Demo de presentación levantada

  Panel web   : $WEB_URL
                Login comercio: tveslosada+2@itba.edu.ar / juancruz
                (Don Julio — pedido PENDING, marcar listo en vivo)

  Botonera GPS: $DOCK_URL/layout
                ⌂ Inicio = rider en Nuñez (norte de Sushi)
                P1 Sushi Belgrano → E1 San Telmo (sur de Don Julio)
                P2 Don Julio Palermo → E2 La Boca

  Rider iOS   : tveslosada+4@itba.edu.ar / juancruz
                1) Check-in (Nuñez) → asigna Sushi
                2) Don Julio marca listo → ruta pasa por P2 camino a E1

  Admin       : tveslosada+1@itba.edu.ar / juancruz

  Re-seed     : $0 seed
  Logs        : $LOG_DIR/
  Detener     : $0 stop

EOF
}

# --- parse args ---
case "${1:-start}" in
  stop) cmd_stop ;;
  seed) cmd_seed ;;
  status) cmd_status ;;
  ios)
    mkdir -p "$LOG_DIR" "$RUN_DIR"
    ensure_mobile_env
    start_ios
    ;;
  dock)
    mkdir -p "$LOG_DIR" "$RUN_DIR"
    start_dock
    printf '\n  Layout: %s/layout\n' "$DOCK_URL"
    ;;
  start|up|"")
    shift || true
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --no-ios) START_IOS=false ;;
        --no-seed) RUN_SEED=false ;;
        -h|--help)
          sed -n '3,12p' "$0" | sed 's/^# \{0,1\}//'
          exit 0
          ;;
        *) die "Opción desconocida: $1" ;;
      esac
      shift
    done
    cmd_start
    ;;
  *) die "Comando desconocido: $1 (usá: start | stop | seed | status | ios | dock)" ;;
esac
