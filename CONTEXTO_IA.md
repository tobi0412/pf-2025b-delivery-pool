# Contexto técnico completo para IA - DeliveryPool

## 1) Resumen del proyecto

`DeliveryPool` es una plataforma de delivery con 3 componentes principales:

- `api/`: backend REST + WebSocket en Spring Boot.
- `web/`: panel web (Next.js) para gestión de negocios, pedidos y riders.
- `mobile/`: app móvil (React Native + Expo) para repartidores.

Dominio principal:
- Negocios (`businesses`) crean pedidos.
- Riders (`riders`) aceptan y entregan pedidos.
- Pedidos (`orders`) evolucionan por estados (`PENDING`, `ASSIGNED`, `IN_TRAVEL`, `DELIVERED`, `CANCELLED`).
- Actualizaciones en tiempo real: **Supabase Realtime** (preferido). STOMP `/topic/pedidos` está **deprecado**.

---

## 2) Stack y tecnologías reales del repo

## Backend (`api/`)
- Java 21
- Spring Boot `3.5.7`
- Spring Web, Validation, Security, WebSocket, Data JPA
- PostgreSQL
- Maven
- SockJS + STOMP (server-side config en `/ws`)

## Web (`web/`)
- Next.js `16`
- React `19`
- TypeScript
- Tailwind CSS v4
- Radix UI (muchos componentes UI)
- Leaflet + React Leaflet (mapa)
- STOMP client + SockJS client
- Geoapify (geocoding y routing)

## Mobile (`mobile/`)
- React Native `0.81.5`
- Expo `54`
- expo-router
- TypeScript
- AsyncStorage
- Expo Location
- STOMP + SockJS
- react-native-maps

---

## 3) Arquitectura de alto nivel

1. Web y Mobile consumen API REST de `api/`.
2. Web y Mobile se suscriben a WebSocket STOMP en `/topic/pedidos`.
3. Backend emite eventos al crear pedido, actualizar estado, o asignar rider.
4. Persistencia principal en PostgreSQL vía JPA.
5. Mobile maneja sesión local de rider con `AsyncStorage` y sincroniza disponibilidad en backend.

---

## 4) Estructura de carpetas importante

- `api/src/main/java/ar/edu/itba/backend/controller/`
  - `OrderController`, `RiderController`, `BusinessController`, `RootController`
  - `PoolController` existe pero está vacío (stub)
- `api/src/main/java/ar/edu/itba/backend/service/`
  - `OrderService`, `RiderService`, `BusinessService`
  - `AuthService` y `PaymentService` existen pero vacíos (stubs)
- `api/src/main/java/ar/edu/itba/backend/config/`
  - `WebSocketConfig`, `SecurityConfig`
- `web/app/`
  - `page.tsx` (dashboard principal)
  - `riders/page.tsx`, `riders/create/page.tsx`
  - `businesses/create/page.tsx`
  - `map/page.tsx`
- `mobile/src/screens/`
  - `PedidosScreen.tsx` (flujo principal actual)
  - `SelectRepartidorScreen.tsx`
  - `HomeScreen.tsx` (pantalla legacy/parcial con IDs hardcodeados)

---

## 5) Backend: capacidades implementadas

## Endpoints principales (nombres actuales)

### Orders (`/api/orders`)
- `GET /api/orders` (filtros opcionales: `status`, `businessId`, `riderId`)
- `POST /api/orders`
- `GET /api/orders/pending`
- `GET /api/orders/{id}`
- `PATCH /api/orders/{id}/status`
- `POST /api/orders/{id}/assign/{riderId}`

### Riders (`/api/riders`)
- `GET /api/riders`
- `GET /api/riders/on-shift`
- `GET /api/riders/{id}`
- `POST /api/riders`
- `PUT /api/riders/{id}`
- `PATCH /api/riders/{id}/location`

### Businesses (`/api/businesses`)
- `GET /api/businesses`
- `GET /api/businesses/{id}`
- `POST /api/businesses`
- `PUT /api/businesses/{id}`

### Root
- `GET /` responde estado API (`DeliveryPool API`, versión, status running).

## Reglas/validaciones visibles
- Creación de orden valida que exista business.
- Asignación de rider:
  - Solo pedidos `PENDING`.
  - Rider debe existir, estar `active` y con check-in activo en slot actual (`on_shift`).
- `setStatus` completa timestamps:
  - `ASSIGNED` -> `assignedDate`
  - `DELIVERED` -> `deliveredDate`

## Tiempo real (WebSocket)
- Configurado broker simple en memoria con prefijos `/topic` y `/queue`.
- Endpoint STOMP `/ws` con y sin SockJS.
- Eventos de pedido emitidos en `/topic/pedidos`.

## Seguridad actual
- Seguridad permisiva (`anyRequest().permitAll()`).
- CORS abierto a `*`.
- Stateless sessions.
- `PasswordEncoder` está, pero no hay auth aplicada en endpoints.

---

## 6) Web: capacidades implementadas

## Dashboard principal (`web/app/page.tsx`)
- Carga negocios y pedidos desde backend.
- Filtra pedidos activos por negocio seleccionado.
- Suscripción STOMP a `/topic/pedidos`.
- Form para crear pedidos.
- Tab de mapa con visualización de pedidos/riders.
- Botón de auto-asignación de pedidos.

## Auto-asignación de pedidos (lógica cliente)
- Obtiene pedidos `PENDING`.
- Obtiene riders disponibles con ubicación.
- Calcula score por rider combinando:
  - Distancia estimada por Geoapify routing.
  - Penalización por carga de pedidos ya asignados.
- Asigna por API `POST /api/orders/{id}/assign/{riderId}`.
- Recalcula lista y refresca mapa.

## Gestión de riders (`web/app/riders/page.tsx`)
- Lista riders.
- Crea rider (ruta separada).
- Permite editar ubicación manual (`PATCH /api/riders/{id}/location`).

## Mapa (`web/app/map/page.tsx`)
- Existe una página de demo/prototipo con datos hardcodeados.
- Usa Geoapify para geocoding y routing.
- No representa necesariamente estado real del backend (ojo al usarla como fuente).

---

## 7) Mobile: capacidades implementadas

## Flujo de autenticación liviano por rider
- Selección de repartidor (sin JWT real).
- Persistencia local con `AsyncStorage`.
- Al seleccionar rider: marca disponible en backend.
- Al cerrar sesión: marca no disponible.

## Pantalla principal operativa (`PedidosScreen.tsx`)
- Carga pedidos pendientes + pedidos asignados al rider.
- Conecta WebSocket y actualiza lista en vivo.
- Permite:
  - Aceptar pedido (`assign`)
  - Iniciar entrega (`ASSIGNED -> IN_TRAVEL`)
  - Completar entrega (`IN_TRAVEL -> DELIVERED`)
- Integra tracking de ubicación con `expo-location`.
- Muestra mapa/ruta de pedido (`PedidoMapView`).
- Gestión de efectivo en mano (leer y actualizar).

## Notas sobre `HomeScreen.tsx`
- Mantiene lógica con rider hardcodeado (`REPARTIDOR_ID = 1`), más legacy.
- La pantalla más alineada al flujo actual es `PedidosScreen.tsx`.

---

## 8) Configuración y entorno

## Backend
- Config principal: `api/src/main/resources/application.properties`
- Puerto: `8080`
- JPA `ddl-auto=create` (entorno de desarrollo, recrea esquema)
- SQL init activado (`spring.sql.init.mode=always`)

## Mobile
- Requiere `EXPO_PUBLIC_API_URL` obligatoria.
- Si no está definida, rompe explícitamente con error en `mobile/src/config/api.config.ts`.
- `WS_URL` se deriva de la misma variable (`<base>/ws`).

## Web
- Usa defaults locales `http://localhost:8080` y `ws://localhost:8080/ws`.
- Geoapify por `NEXT_PUBLIC_GEOAPIFY_API_KEY`.

## Docker y ejecución local (detallado)

## `api/docker-compose.yml`
- Servicios:
  - `postgres` (`postgres:16`) con volumen persistente `postgres_data`.
  - `backend` (build local por `Dockerfile`).
- Puertos host:
  - `5432:5432` (Postgres)
  - `8080:8080` (API)
- Variables clave del backend en compose:
  - `SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/deliverypool`
  - `SPRING_DATASOURCE_USERNAME=postgres`
  - `SPRING_DATASOURCE_PASSWORD=postgres`
  - `SPRING_JPA_HIBERNATE_DDL_AUTO=create`
  - `JWT_SECRET=...`
- Comandos típicos:
  - levantar: `cd api && docker-compose up --build`
  - bajar: `cd api && docker-compose down`
  - reset con datos limpios: `cd api && docker-compose down -v && docker-compose up --build`

## `mobile/docker-compose.yml`
- Servicio `mobile` (Expo dentro de contenedor `deliverypool-mobile`).
- Puertos host:
  - `8081:8081`
  - `19000:19000`
  - `19001:19001`
- Usa volumen de código para desarrollo: `.:/app`.
- Variables importantes:
  - `EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL:-}` (obligatoria para API)
  - `EXPO_MODE=tunnel` por defecto (se puede cambiar a `lan`)
  - `EXPO_PUBLIC_GEOAPIFY_API_KEY` y `NEXT_PUBLIC_GEOAPIFY_API_KEY`
- Comandos típicos:
  - levantar: `cd mobile && docker-compose up --build`
  - bajar: `cd mobile && docker-compose down`

## `web` (sin docker-compose en este repo)
- El frontend web se ejecuta localmente con Node:
  - `cd web`
  - `npm install --legacy-peer-deps`
  - `npm run dev`
- Puerto esperado: `3000`.

## Orden recomendado de arranque
1. Backend + DB: `cd api && docker-compose up --build`
2. Web: `cd web && npm run dev`
3. Mobile (si se usa): `cd mobile && docker-compose up --build`

## Troubleshooting Docker frecuente
- **API no responde**: verificar contenedor `deliverypool_backend` y puerto `8080`.
- **Problemas de esquema/datos**: ejecutar reset `docker-compose down -v` en `api/`.
- **Mobile no conecta al backend**: `EXPO_PUBLIC_API_URL` no puede ser `localhost` si la app corre en dispositivo; usar IP accesible desde el teléfono.
- **Expo en mobile**: `EXPO_MODE=tunnel` simplifica conexión; `lan` mejora rendimiento pero requiere misma red.
- **Conflictos de puertos**: revisar ocupación de `5432`, `8080`, `8081`, `19000`, `19001`.

---

## 9) Estado de implementación (importante para otra IA)

## Implementado y funcional (según código)
- CRUD básico de negocios y riders.
- Flujo principal de pedidos (crear, listar, asignar, transición de estado).
- Realtime updates por WebSocket.
- UI web de operación diaria.
- App móvil con flujo de rider y tracking.

## Parcial / pendiente / stub
- `AuthService` vacío.
- `PaymentService` vacío.
- `PoolController` vacío.
- Seguridad sin restricciones reales (`permitAll`).
- Sin paginación real (topes fijos como `0,100` en varios servicios).
- `web/app/map/page.tsx` usa datos hardcodeados.

---

## 10) Inconsistencias detectadas que otra IA debe conocer

1. El `README.md` no refleja 100% el estado actual:
   - menciona Java 17, pero `pom.xml` usa Java 21.
   - muestra rutas en español (`/api/pedidos`, `/api/repartidores`) pero el backend usa `/api/orders` y `/api/riders`.
2. Existen archivos vacíos no versionados en `web/`:
   - `web/deliverypool@0.1.0`
   - `web/next`
   (probablemente artefactos locales; validar antes de limpiar o commitear).
3. Hay componentes y pantallas que parecen coexistir entre prototipo y versión operativa; conviene elegir `PedidosScreen.tsx` como fuente principal en mobile.

---

## 11) Flujos de negocio resumidos

## Flujo pedido end-to-end
1. Comercio crea pedido en web (`POST /api/orders`).
2. Backend persiste pedido `PENDING` y emite evento WebSocket.
3. Rider lo toma desde mobile o web auto-asigna.
4. Estado pasa a `ASSIGNED`.
5. Rider inicia viaje -> `IN_TRAVEL`.
6. Rider confirma entrega -> `DELIVERED`.

## Flujo disponibilidad rider
1. Rider se selecciona en app -> backend lo marca disponible.
2. Puede aceptar pedidos.
3. Al cerrar sesión -> backend lo marca no disponible.

---

## 12) Recomendaciones para una IA que continúe el proyecto

- Verificar siempre endpoints reales en controladores (`/api/orders`, `/api/riders`, `/api/businesses`) antes de tocar frontend.
- Tratar `README.md` como orientación inicial, no como verdad absoluta.
- Si se trabaja en mobile, confirmar que `EXPO_PUBLIC_API_URL` esté bien configurada.
- Si se trabaja en seguridad, partir de `SecurityConfig` (hoy abierto) y de los stubs `AuthService`.
- Si se trabaja en mapa web, distinguir entre:
  - mapa operativo integrado en dashboard;
  - página `web/app/map/page.tsx` con datos hardcodeados.

---

## 13) Archivos clave para onboarding rápido (orden sugerido)

1. `README.md`
2. `api/src/main/java/ar/edu/itba/backend/controller/OrderController.java`
3. `api/src/main/java/ar/edu/itba/backend/service/OrderService.java`
4. `api/src/main/java/ar/edu/itba/backend/config/WebSocketConfig.java`
5. `web/app/page.tsx`
6. `mobile/src/screens/PedidosScreen.tsx`
7. `mobile/src/contexts/AuthContext.tsx`
8. `mobile/src/config/api.config.ts`

---

## 14) Nota final

Este documento describe el estado observado en código actualmente (fuente de verdad). Si el repositorio sigue evolucionando, actualizar especialmente:
- endpoints y contratos DTO,
- reglas de seguridad/autenticación,
- y diferencias entre documentación (`README`) y código real.
