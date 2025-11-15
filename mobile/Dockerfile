# Usar imagen base de Node.js LTS
FROM node:20-alpine

# Instalar dependencias del sistema necesarias para Expo
RUN apk add --no-cache \
    git \
    python3 \
    make \
    g++

# Establecer directorio de trabajo
WORKDIR /app

# Copiar archivos de configuración de dependencias
COPY package.json package-lock.json* ./

# Instalar dependencias con legacy-peer-deps para resolver conflictos
RUN npm install --legacy-peer-deps

# Instalar dependencias faltantes requeridas por expo-router con versiones correctas
RUN npm install react-native-safe-area-context@~5.6.0 react-native-screens@~4.4.0 expo-linking@~8.0.8 @react-native-async-storage/async-storage@^2.1.0 --legacy-peer-deps

# Instalar @expo/ngrok globalmente para soporte de tunnels
RUN npm install -g @expo/ngrok@^4.1.0 --legacy-peer-deps

# Copiar el resto de los archivos de la aplicación
COPY . .

# Generar assets placeholder si no existen
RUN mkdir -p assets && \
    if [ ! -f assets/icon.png ]; then \
      node scripts/generate-assets.js || \
      (echo "⚠️  No se pudieron generar assets. Asegúrate de crear iconos reales antes de publicar." && \
       touch assets/icon.png assets/splash.png assets/adaptive-icon.png assets/favicon.png); \
    fi

# Exponer el puerto por defecto de Expo
EXPOSE 8081

# Variables de entorno para Expo
ENV EXPO_DEVTOOLS_LISTEN_ADDRESS=0.0.0.0
ENV REACT_NATIVE_PACKAGER_HOSTNAME=0.0.0.0
ENV EXPO_MODE=tunnel
ENV EXPO_NO_TELEMETRY=1
ENV EXPO_NO_DOCTOR=1

# Comando para iniciar Expo (evalúa EXPO_MODE en tiempo de ejecución)
# Usa --no-dev para evitar modo desarrollo interactivo
CMD sh -c 'if [ "$EXPO_MODE" = "lan" ]; then echo "Starting Expo in LAN mode..."; npx expo start --lan; else echo "Starting Expo in Tunnel mode..."; npx expo start --tunnel; fi'

