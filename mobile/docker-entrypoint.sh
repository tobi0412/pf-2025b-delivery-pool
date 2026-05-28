#!/bin/sh
set -e

# Metro debe anunciar una IP alcanzable desde el teléfono (IP Wi‑Fi del Mac), no 0.0.0.0 ni la IP del contenedor.
if [ "$EXPO_MODE" = "lan" ]; then
  HOST="${EXPO_PACKAGER_HOSTNAME:-$REACT_NATIVE_PACKAGER_HOSTNAME}"
  if [ -z "$HOST" ] || [ "$HOST" = "0.0.0.0" ]; then
    echo "ERROR: En modo LAN definí EXPO_PACKAGER_HOSTNAME con la IP Wi‑Fi de tu Mac (ej. 192.168.1.59)."
    echo "       En mobile/.env o al levantar: EXPO_PACKAGER_HOSTNAME=192.168.1.59 docker compose up"
    exit 1
  fi
  export REACT_NATIVE_PACKAGER_HOSTNAME="$HOST"
  echo "Expo LAN → el teléfono debe usar exp://${HOST}:8081 (misma Wi‑Fi que el Mac)"
  exec npx expo start --lan --port 8081
fi

echo "Expo tunnel → escaneá el QR de la terminal (no uses exp://192.168.x.x manualmente)"
exec npx expo start --tunnel --port 8081
