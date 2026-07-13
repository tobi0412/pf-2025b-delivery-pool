#!/usr/bin/env bash
#
# Mueve la ubicación del Simulador iOS para demo de entregas (Pool A / seed-demo).
#
# Requisitos:
#   - macOS + Xcode + Simulador iOS abierto (Expo app del rider en primer plano)
#   - Rider logueado: jboullosagutierrez+110@itba.edu.ar (Tomás Benítez)
#   - 2–3 pedidos ASSIGNED o IN_TRAVEL en el pool Palermo–Belgrano
#
# La app mobile sincroniza ubicación cada ~10s y al detectar cambios de Custom Location.
#
# Uso:
#   ./scripts/ios-simulator-delivery-demo.sh              # modo manual (Enter entre fases)
#   ./scripts/ios-simulator-delivery-demo.sh --auto       # recorre todo solo
#   ./scripts/ios-simulator-delivery-demo.sh --step 3     # salta a una fase
#   SIM_DEVICE=<udid> ./scripts/ios-simulator-delivery-demo.sh
#
# Botonera web (recomendado para presentar):
#   cd scripts/ios-simulator-delivery-demo && npm start
#   → http://127.0.0.1:4177
#
# Variables opcionales:
#   SIM_DEVICE   default: booted
#   STEP_SEC     segundos entre puntos intermedios (default: 2)
#   PAUSE_SEC    segundos de pausa en pickup/entrega con --auto (default: 12)

set -euo pipefail

DEVICE="${SIM_DEVICE:-booted}"
STEP_SEC="${STEP_SEC:-2}"
PAUSE_SEC="${PAUSE_SEC:-12}"
AUTO=false
FROM_STEP=1

usage() {
  sed -n '3,22p' "$0" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --auto) AUTO=true; shift ;;
    --step)
      FROM_STEP="${2:?Falta número de fase}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Opción desconocida: $1" >&2
      usage
      exit 1
      ;;
  esac
done

set_location() {
  local lat="$1"
  local lon="$2"
  xcrun simctl location "$DEVICE" set "$lat,$lon"
}

# Interpola N pasos entre (lat1,lon1) y (lat2,lon2), sin incluir el origen.
interpolate_move() {
  local lat1="$1" lon1="$2" lat2="$3" lon2="$4" steps="${5:-6}"
  awk -v lat1="$lat1" -v lon1="$lon1" -v lat2="$lat2" -v lon2="$lon2" -v n="$steps" '
    BEGIN {
      for (i = 1; i <= n; i++) {
        t = i / n
        printf "%.6f %.6f\n", lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t
      }
    }
  ' | while read -r lat lon; do
    set_location "$lat" "$lon"
    sleep "$STEP_SEC"
  done
}

pause_phase() {
  local msg="$1"
  echo ""
  echo "▶ $msg"
  if $AUTO; then
    echo "   (pausa ${PAUSE_SEC}s — acción en la app)"
    sleep "$PAUSE_SEC"
  else
    echo "   Acción en la app del rider, luego Enter para continuar..."
    read -r
  fi
}

# Coordenadas del seed-demo (catalog.mjs, Pool A)
# Rider Tomás (+110)
RIDER_LAT=-34.585
RIDER_LON=-58.422

# Comercios
DON_JULIO_LAT=-34.5862
DON_JULIO_LON=-58.4241
CAFE_MARTINEZ_LAT=-34.5889
CAFE_MARTINEZ_LON=-58.4305
SANJUANINO_LAT=-34.5897
SANJUANINO_LON=-58.3875

# Destinos
SANTA_FE_LAT=-34.5828
SANTA_FE_LON=-58.4112
THAMES_LAT=-34.5889
THAMES_LON=-58.4322
ARENALES_LAT=-34.5925
ARENALES_LON=-58.3988

CURRENT_LAT="$RIDER_LAT"
CURRENT_LON="$RIDER_LON"

seed_position_for_step() {
  case "$1" in
    1) CURRENT_LAT="$RIDER_LAT"; CURRENT_LON="$RIDER_LON" ;;
    2) CURRENT_LAT="$RIDER_LAT"; CURRENT_LON="$RIDER_LON" ;;
    3) CURRENT_LAT="$SANTA_FE_LAT"; CURRENT_LON="$SANTA_FE_LON" ;;
    4) CURRENT_LAT="$THAMES_LAT"; CURRENT_LON="$THAMES_LON" ;;
    *) CURRENT_LAT="$RIDER_LAT"; CURRENT_LON="$RIDER_LON" ;;
  esac
  set_location "$CURRENT_LAT" "$CURRENT_LON"
}

run_leg() {
  local label="$1"
  local dest_lat="$2"
  local dest_lon="$3"
  local pause_msg="${4:-}"

  echo "→ $label"
  interpolate_move "$CURRENT_LAT" "$CURRENT_LON" "$dest_lat" "$dest_lon" 6
  CURRENT_LAT="$dest_lat"
  CURRENT_LON="$dest_lon"
  set_location "$CURRENT_LAT" "$CURRENT_LON"
  if [[ -n "$pause_msg" ]]; then
    pause_phase "$pause_msg"
  fi
}

echo "Simulador: $DEVICE"
echo "Modo: $($AUTO && echo 'automático' || echo 'manual')"
echo ""
echo "Flujo demo (3 entregas):"
echo "  1. Posición inicial del rider"
echo "  2. Pickup Don Julio → Entrega Santa Fe 3200"
echo "  3. Pickup Café Martínez → Entrega Thames 1600"
echo "  4. Pickup El Sanjuanino → Entrega Arenales 2400"
echo ""

seed_position_for_step "$FROM_STEP"

if [[ "$FROM_STEP" -eq 1 ]]; then
  echo "→ Fase 1: posición inicial (Tomás Benítez)"
  pause_phase "Rider en mapa. Asigná / aceptá el primer pedido (Don Julio → Santa Fe)."
fi

if [[ "$FROM_STEP" -le 2 ]]; then
  run_leg "Pickup 1: Don Julio Grill" "$DON_JULIO_LAT" "$DON_JULIO_LON" \
    "En el local: marcá RETIRADO / IN_TRAVEL."
  run_leg "Entrega 1: Av. Santa Fe 3200" "$SANTA_FE_LAT" "$SANTA_FE_LON" \
    "En destino: marcá ENTREGADO."
fi

if [[ "$FROM_STEP" -le 3 ]]; then
  if [[ "$FROM_STEP" -eq 3 ]]; then
    pause_phase "Segundo pedido listo (Café Martínez → Thames)."
  fi
  run_leg "Pickup 2: Café Martínez Palermo" "$CAFE_MARTINEZ_LAT" "$CAFE_MARTINEZ_LON" \
    "Segundo pedido: retirá en Café Martínez."
  run_leg "Entrega 2: Thames 1600" "$THAMES_LAT" "$THAMES_LON" \
    "Entregá el segundo pedido."
fi

if [[ "$FROM_STEP" -le 4 ]]; then
  if [[ "$FROM_STEP" -eq 4 ]]; then
    pause_phase "Tercer pedido listo (El Sanjuanino → Arenales)."
  fi
  run_leg "Pickup 3: Empanadas El Sanjuanino" "$SANJUANINO_LAT" "$SANJUANINO_LON" \
    "Tercer pedido: retirá en El Sanjuanino."
  run_leg "Entrega 3: Arenales 2400" "$ARENALES_LAT" "$ARENALES_LON" \
    "Entregá el tercer pedido. Demo completa."
fi

echo ""
echo "✅ Recorrido demo finalizado."
