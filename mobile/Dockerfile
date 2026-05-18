# Imagen base Node LTS (Debian slim: evita gcc/g++ de Alpine ~1GB y fallos I/O al extraer)
FROM node:20-bookworm-slim

# Solo git: Expo/Metro no compilan nativos en build; npm usa binarios prebuilt de RN
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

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

ENV EXPO_DEVTOOLS_LISTEN_ADDRESS=0.0.0.0
ENV EXPO_MODE=tunnel
ENV EXPO_NO_TELEMETRY=1
ENV EXPO_NO_DOCTOR=1

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]

