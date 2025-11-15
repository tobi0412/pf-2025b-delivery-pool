# 🚚 DeliveryPool - Sistema de Delivery Colaborativo

Sistema completo de gestión de pedidos en tiempo real con arquitectura de microservicios. Incluye backend en Spring Boot, panel web para comercios y aplicación móvil para repartidores.

## 📋 Descripción

**DeliveryPool** es una plataforma que permite a los comercios gestionar pedidos de delivery. Los comercios pueden cargar pedidos desde un panel web y recibir actualizaciones en tiempo real a través de WebSockets. Los repartidores pueden ver y aceptar pedidos desde la aplicación móvil.

## 🛠 Stack Tecnológico

- **Backend**: Spring Boot 3.2 + Java 17 + PostgreSQL 16
- **Frontend Web**: Next.js 16 + React 19 + TypeScript
- **App Móvil**: React Native + Expo + TypeScript
- **WebSockets**: Spring WebSocket + STOMP

## ⚠️ Requisitos Obligatorios

- **Docker** (versión 20.10 o superior)
- **Docker Compose** (versión 2.0 o superior)
- **Node.js 20+** y npm (para frontends)

## 🚀 Inicio Rápido

### 1️⃣ Backend (API)

El backend se ejecuta exclusivamente con Docker:

```bash
cd api
docker-compose up --build
```

El backend estará disponible en `http://localhost:8080`

**⚠️ Primera vez o después de cambios en la base de datos:**
```bash
cd api
docker-compose down -v
docker-compose up --build
```

Esto creará automáticamente:
- 3 comercios de prueba
- 5 repartidores de prueba (inicialmente NO disponibles)
- Tablas necesarias

**📝 Nota sobre disponibilidad de repartidores:**
Los repartidores inician como "no disponibles" hasta que abren su perfil en la app móvil. Cuando cierran sesión, vuelven a "no disponibles".

**Comandos útiles:**
- Detener: `docker-compose down`
- Ver logs: `docker-compose logs -f`
- Reiniciar: `docker-compose restart`
- Reiniciar con datos limpios: `docker-compose down -v && docker-compose up --build`

### 2️⃣ Frontend Web

```bash
cd web
npm install --legacy-peer-deps
npm run dev
```

El frontend web estará disponible en `http://localhost:3000`

### 3️⃣ App Móvil (Repartidores)

La aplicación móvil se ejecuta mediante Docker utilizando Expo:

```bash
cd mobile
docker-compose up --build
```

Una vez iniciado el contenedor, se mostrará un código QR en la terminal. Para conectar un dispositivo:

1. **Instalar Expo Go** en el dispositivo móvil:
   - [Android - Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent)
   - [iOS - App Store](https://apps.apple.com/app/expo-go/id982107779)

2. **Escanear el código QR** utilizando Expo Go (Android) o la aplicación Cámara (iOS)

3. La aplicación se conectará automáticamente al servidor de desarrollo

**Comandos de gestión:**
- Detener: `docker-compose down`
- Ver logs: `docker logs deliverypool-mobile -f`
- Recargar aplicación: Presionar `r` en la terminal o reiniciar Expo Go

#### Funcionalidades de la App Móvil

- 📱 Ver pedidos pendientes en tiempo real
- ✅ Aceptar pedidos disponibles
- 🗺️ **Visualizar rutas de entrega con Stadia Maps**
- 📍 Seguimiento de ubicación en tiempo real
- 🚚 Cambiar estado del pedido (Asignado → En Camino → Entregado)
- 📏 Calcular distancia y tiempo estimado de entrega
- 🔔 Notificaciones en tiempo real vía WebSocket

## 📡 Endpoints Principales

### Pedidos
- `POST /api/pedidos` - Crear pedido
- `GET /api/pedidos` - Listar pedidos
- `GET /api/pedidos/pendientes` - Pedidos pendientes
- `GET /api/pedidos/{id}` - Obtener pedido por ID
- `PATCH /api/pedidos/{id}/estado` - Actualizar estado

### Repartidores
- `GET /api/repartidores` - Listar repartidores
- `GET /api/repartidores/{id}` - Obtener repartidor por ID
- `GET /api/repartidores/disponibles` - Repartidores disponibles

**WebSocket**: `ws://localhost:8080/ws` (Protocolo STOMP)

📖 **Documentación detallada**: [api/README_REPARTIDORES.md](api/README_REPARTIDORES.md)

## 📂 Estructura del Proyecto

```
pf-2025b-delivery-pool/
├── api/              # Backend - Spring Boot (Docker obligatorio)
│   ├── docker-compose.yml
│   ├── Dockerfile
│   └── src/
├── web/              # Frontend Web - Next.js
├── mobile/           # App Móvil - React Native + Expo
│   ├── docker-compose.yml
│   ├── Dockerfile
│   ├── app.json      # Configuración de Expo
│   └── src/
└── README.md         # Este archivo
```

## 🔧 Configuración

### Variables de Entorno del Backend

Las variables están configuradas en `api/docker-compose.yml`:

- `DB_HOST`: postgres
- `DB_PORT`: 5432
- `DB_NAME`: deliverypool
- `DB_USER`: postgres
- `DB_PASSWORD`: postgres
- `JWT_SECRET`: your-super-secret-jwt-key-change-in-production-256-bits-minimum

Para entornos de producción, se debe editar `api/docker-compose.yml` y actualizar estas variables según corresponda.

### 🔗 Configuración de la URL del Backend en la App Móvil

**Importante:** La aplicación móvil se ejecuta en el dispositivo físico del usuario, no en un servidor. Las peticiones HTTP se realizan desde el dispositivo, por lo que no se puede utilizar `localhost` como dirección del backend.

La URL del backend debe configurarse mediante la variable de entorno `EXPO_PUBLIC_API_URL`. Esta variable no debe incluirse en el repositorio por razones de seguridad.

### 🗺️ Configuración de Mapas (Stadia Maps)

La aplicación móvil incluye visualización de rutas de entrega con Stadia Maps. Para más detalles, consulta [mobile/STADIA_MAPS_CONFIG.md](mobile/STADIA_MAPS_CONFIG.md).

**Configuración rápida:**
- **Sin API Key:** Funciona por defecto con límites de uso
- **Con API Key (Recomendado):** Obtén una cuenta gratuita en [stadiamaps.com](https://stadiamaps.com/)

Para configurar con API Key, agrega al archivo `.env`:
```env
EXPO_PUBLIC_STADIA_API_KEY=tu-api-key-aqui
```

#### Configuración mediante Variable de Entorno

**Método 1: Archivo `.env` (Recomendado)**

1. Copiar el archivo de ejemplo:
   ```bash
   cd mobile
   cp .env.example .env
   ```

2. Editar el archivo `.env` y configurar la URL del backend:

   **Para URL pública (producción):**
   ```env
   EXPO_PUBLIC_API_URL=http://DIRECCION_IP_PUBLICA:8080
   ```

   **Para URL local (desarrollo):**
   ```env
   EXPO_PUBLIC_API_URL=http://192.168.0.77:8080
   ```

**Método 2: Variable de entorno del sistema**

Configurar la variable antes de ejecutar Docker:

**Windows PowerShell:**
```powershell
$env:EXPO_PUBLIC_API_URL="http://DIRECCION_IP:8080"
cd mobile
docker-compose up
```

**Mac/Linux:**
```bash
export EXPO_PUBLIC_API_URL="http://DIRECCION_IP:8080"
cd mobile
docker-compose up
```

#### Obtener la Dirección IP Local

Para desarrollo local, obtener la dirección IP del sistema:

**Windows:**
```powershell
ipconfig
```
Buscar "IPv4 Address" en el adaptador de red WiFi/Ethernet activo (ejemplo: `192.168.0.77`)

**Mac/Linux:**
```bash
ifconfig
# o
ip addr
```
Buscar la dirección IP en la interfaz `en0` (WiFi) o `eth0` (Ethernet)

#### Requisitos para URL Local

- El dispositivo móvil y la computadora deben estar en la misma red WiFi
- El backend debe estar ejecutándose y ser accesible desde la red local
- El firewall no debe bloquear el puerto 8080


