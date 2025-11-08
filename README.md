# 🚚 DeliveryPool - Sistema de Delivery Colaborativo

Sistema completo de gestión de pedidos en tiempo real con arquitectura de microservicios. Incluye backend en Spring Boot y panel web para comercios.

## 📋 Descripción

**DeliveryPool** es una plataforma que permite a los comercios gestionar pedidos de delivery. Los comercios pueden cargar pedidos desde un panel web y recibir actualizaciones en tiempo real a través de WebSockets.

## 🛠 Stack Tecnológico

- **Backend**: Spring Boot 3.2 + Java 17 + PostgreSQL 16
- **Frontend Web**: Next.js 16 + React 19 + TypeScript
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

**Comandos útiles:**
- Detener: `docker-compose down`
- Ver logs: `docker-compose logs -f`
- Reiniciar: `docker-compose restart`

### 2️⃣ Frontend Web

```bash
cd web
npm install --legacy-peer-deps
npm run dev
```

El frontend web estará disponible en `http://localhost:3000`

## 📡 Endpoints Principales

- `POST /api/pedidos` - Crear pedido
- `GET /api/pedidos` - Listar pedidos
- `GET /api/pedidos/pendientes` - Pedidos pendientes
- `PATCH /api/pedidos/{id}/estado` - Actualizar estado

**WebSocket**: `ws://localhost:8080/ws` (Protocolo STOMP)

## 📂 Estructura del Proyecto

```
pf-2025b-delivery-pool/
├── api/              # Backend - Spring Boot (Docker obligatorio)
│   ├── docker-compose.yml
│   ├── Dockerfile
│   └── src/
├── web/              # Frontend Web - Next.js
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

Para producción, edita `api/docker-compose.yml` y actualiza estas variables.

