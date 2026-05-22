# Diseño de Bajo Nivel

En el diseño de bajo nivel se detalla la estructura interna de cada aplicación del sistema: organización de módulos, distribución de responsabilidades y mecanismos de comunicación entre capas. El objetivo es describir cómo se materializa la arquitectura de alto nivel en código, manteniendo separación de responsabilidades, trazabilidad operativa y capacidad de evolución.

Cada componente (backend, web y mobile) sigue un diseño por capas o por dominios funcionales. La Figura 7 presenta el esquema general de capas compartido por las tres aplicaciones; las Figuras 8, 9 y 10 detallan la estructura interna de cada una.

![Figura 7: Diagrama de capas de cada sistema](figuras/figura-7-capas.png)

## Backend

El backend es un **monolito modular** desarrollado con **Spring Boot** y **Java**, expuesto como **API REST**. Toda la lógica de negocio, validaciones, planificación de rutas, controles antifraude y persistencia transaccional se concentran en este componente. Los clientes web y mobile **no escriben directamente** en la base de datos: todas las mutaciones pasan por la API autenticada con JWT de Supabase Auth.

### Organización por capas

| Capa | Responsabilidad | Ubicación principal |
| :---- | :---- | :---- |
| Presentación | Exposición de endpoints REST, validación de entrada, mapeo a DTOs | `controller/` |
| Servicio | Orquestación de reglas de negocio y coordinación entre módulos | `service/` |
| Planificación | Optimizador de asignación pedido–repartidor y ruteo | `planning/` |
| Persistencia | Acceso a PostgreSQL vía JPA/Hibernate | `persistence/` |
| Modelo | Entidades, enums, DTOs y mappers | `model/`, `dto/` |
| Programación | Tareas periódicas y respaldo del optimizador | `scheduling/` |
| Configuración | Seguridad, propiedades operativas, integraciones | `config/` |
| Excepciones | Errores de dominio y respuestas HTTP uniformes | `exception/`, `controller/advice/` |

### Capa de presentación

Contiene los controladores REST que exponen la API hacia los frontends. Cada controlador delega en un servicio de dominio y devuelve DTOs, evitando exponer entidades JPA.

Principales controladores:

- **BusinessController** — CRUD de comercios y datos operativos del local.
- **RiderController** — Perfil del repartidor, disponibilidad, ubicación GPS, sugerencias de rendición y cumplimiento.
- **PoolController** — Administración de pools, membresía, invitaciones, solicitudes de ingreso y configuración operativa.
- **OrderController** — Creación, consulta, cambio de estado e incidencias de pedidos.
- **PaymentController** — Cobros en efectivo y rendiciones bilaterales comercio–repartidor.
- **LiquidationController** y **HonorarioController** — Cierres de liquidación, costos y honorarios del pool.
- **CashCompensationController** — Compensación diaria de faltantes de efectivo con comprobantes.
- **ShiftReservationController** y **PoolShiftSlotController** — Grilla de turnos y reservas de repartidores.
- **PublicPoolGeoController** — Endpoints públicos de discovery geográfico de pools.
- **InternalCommerceRegistrationController** — Registro interno de comercios desde flujos web.

El manejo centralizado de errores recae en **GenericControllerAdvice**, que traduce excepciones de dominio (`NotFoundException`, `SlotFullException`, etc.) a respuestas HTTP estructuradas.

### Capa de servicio

Agrupa la lógica de negocio y coordina persistencia, planificación, notificaciones e integraciones externas.

Servicios principales por dominio:

| Dominio | Servicios | Función |
| :---- | :---- | :---- |
| Identidad y acceso | **AuthService** | Resolución de identidad a partir del JWT de Supabase |
| Comercios | **BusinessService** | Alta, edición y baja de locales |
| Repartidores | **RiderService**, **RiderComplianceService**, **RiderAssignmentEligibilityService** | Perfil, elegibilidad para asignación, eventos de cumplimiento |
| Pools | **PoolService**, **PoolJoinRequestService**, **PoolDiscoveryService**, **PoolAutoAssignmentService** | Membresía, discovery, invitaciones y auto-asignación de riders |
| Turnos | **PoolShiftSlotService**, **ShiftReservationService**, **PoolShiftSlotCleanupService** | Grilla horaria, reservas, check-in/out y limpieza |
| Pedidos | **OrderService**, **OrderReassignService**, **OrderIncidentService** | Ciclo de vida del pedido, reasignación e incidencias |
| Efectivo y antifraude | **PaymentService**, **SettlementSuggestionService**, **SettlementGraceService**, **CashBalanceService**, **CashCompensationService** | Topes, rendiciones, gracia operativa, saldos y compensaciones |
| Liquidaciones | **LiquidationService**, **HonorarioService**, **HonorarioAdjustmentService** | Cierres periódicos, costos y ajustes |
| Planificación | **PoolAutoAssignmentService**, **PlanningCoordinatesHydrationService**, **PoolPlanningDiagnosticsService** | Disparo y diagnóstico del optimizador |
| Integraciones | **GeoapifyGeocodeService**, **EmailService**, **NotificationService** | Geocoding, correo y push notifications |

La capa de servicio publica eventos de dominio (por ejemplo, **PoolPlanningTriggerEvent**) ante cambios que requieren recalcular asignaciones: nuevo pedido, rider disponible, entrega finalizada o cancelación.

### Capa de planificación (`planning/`)

Componente especializado del backend, desacoplado de los controladores REST. Implementa el optimizador de asignación descrito en la sección *Algoritmo De Asignación De Prioridad*.

Componentes clave:

- **PlanningPoolContextFactory** — Construye el contexto operativo por pool (pedidos elegibles, riders, turnos, efectivo, coordenadas).
- **PlanningPrefetchSelector** — Reduce el espacio de búsqueda antes del matching.
- **BatchMinCostMatcher** — Emparejamiento bipartito de costo mínimo (algoritmo húngaro).
- **PickupDeliveryOptimizer** / **GeoapifyRoutePlannerPickupDeliveryOptimizer** — Ordenamiento de paradas pickup/delivery.
- **TravelCostsEstimator** / **GeoapifyRoutingTravelCostsEstimator** — Estimación de tiempos y distancias vía Geoapify.
- **PlanningMetricsService** — Métricas de corridas de planificación.

El optimizador respeta restricciones de negocio: pertenencia al pool, booking de turno vigente, tope de efectivo, bloqueos por rendición vencida y coordenadas válidas.

### Capa de persistencia

Implementada con **JPA/Hibernate** sobre **PostgreSQL** (administrado por Supabase). Cada DAO encapsula consultas y transacciones sobre un agregado de datos.

- **BusinessJpaDao**, **RiderJpaDao**, **PoolJpaDao** — Entidades base del dominio cooperativo.
- **OrderJpaDao**, **OrderIncidentJpaDao** — Pedidos e incidencias operativas.
- **PaymentJpaDao**, **LiquidationJpaDao**, **CashCompensationCycleJpaDao**, **CashCompensationTransferJpaDao** — Efectivo, liquidaciones y compensaciones.
- **PoolJoinRequestJpaDao**, **PoolInvitationJpaDao** — Adhesión e invitaciones a pools.
- **PoolShiftSlotJpaDao**, **ShiftReservationJpaDao**, **ShiftReservationEventJpaDao** — Turnos y reservas.
- **RiderComplianceEventJpaDao**, **RiderHonorarioAdjustmentJpaDao** — Cumplimiento y ajustes de honorarios.
- **DaoUtils** — Utilidades transversales (paginación, conteos).

### Capa de programación (`scheduling/`)

Tareas `@Scheduled` que complementan la lógica reactiva del optimizador:

- **PoolPlanningBackupScheduler** — Corrida periódica de respaldo del optimizador.
- **OrderReadyPromotionScheduler** — Promoción automática de pedidos a estado `READY`.
- **LiquidationPeriodScheduler** — Apertura/cierre de períodos de liquidación.
- **DailyCashCompensationScheduler** — Ciclos diarios de compensación de efectivo.
- **SettlementGraceScheduler** y **SettlementOverdueBlockScheduler** — Gracia y bloqueo por rendición vencida.
- **ShiftCheckInReminderScheduler** y **ShiftNoShowScheduler** — Recordatorios y no-show en turnos.

### Capa de configuración y seguridad

- **SecurityConfig** y **SupabaseJwtConfig** — Validación de JWT emitidos por Supabase Auth; conversión a roles de aplicación (`AppJwtAuthenticationConverter`).
- **PlanningProperties**, **ShiftsProperties**, **CashSettlementProperties**, **CashCompensationProperties**, **PoolDiscoveryProperties** — Parámetros operativos externalizados.
- **S3CashCompensationProofStorage** — Almacenamiento de comprobantes de compensación en S3.

### Comunicación con clientes y servicios externos

Flujo de escritura y lectura en tiempo real:

```
Cliente → POST/PATCH API REST → PostgreSQL → Supabase Realtime → Clientes suscriptos
```

- **Escrituras:** exclusivamente vía API REST autenticada.
- **Lecturas en tiempo real:** Supabase Realtime sobre tablas publicadas (`orders`, `riders`, `payments`, `shift_reservations`, etc.).
- **Geocoding y ruteo:** **Geoapify** como proveedor actual, integrado mediante interfaces intercambiables (`SelectableTravelCostsEstimator`, `SelectableRouteLegGeometryProvider`) que permiten sustituir el proveedor sin modificar la lógica de negocio.

> **Nota de evolución:** existe configuración legacy de WebSocket/STOMP en el backend, pero **no constituye el camino principal** de sincronización. La arquitectura vigente utiliza Supabase Realtime; la migración futura a Redis + WebSockets propios se describe en la sección *Estrategia de Evolución y Migración*.

![Figura 8: Diagrama de bajo nivel del backend](figuras/figura-8-backend.png)

---

## Frontend — Web

El frontend web es un **panel de gestión operativa** para comercios administradores de pools. Está implementado con **Next.js** (App Router) y **React** como librería de UI. A diferencia de una SPA clásica montada en un único `index.html`, Next.js combina renderizado del lado del servidor (SSR), generación estática (SSG) y componentes cliente (`"use client"`) según la necesidad de cada pantalla.

### Estructura del proyecto

| Directorio | Rol |
| :---- | :---- |
| `app/` | Rutas y layouts del App Router (páginas, middleware, API routes internas) |
| `components/` | Componentes de UI reutilizables y secciones de dominio (pool, mapa, liquidaciones) |
| `components/ui/` | Biblioteca de componentes base (shadcn/ui: botones, tablas, diálogos, tabs) |
| `lib/` | Cliente HTTP, utilidades de dominio, geocoding, helpers de fecha/rol |
| `hooks/` | Hooks React transversales (realtime, toast, detección mobile) |
| `src/pages/` | Pantallas legacy en migración gradual hacia `app/` |

### Capa de acceso a datos

Toda comunicación con el backend se realiza mediante **`apiFetch`** (`lib/api-client.ts`):

1. Obtiene la sesión de Supabase en el navegador.
2. Adjunta el JWT como header `Authorization: Bearer`.
3. Reintenta una vez ante respuesta `401` tras refresh de sesión.

Las mutaciones (crear pedido, confirmar rendición, cerrar liquidación) **siempre** usan este cliente REST. No se escribe directamente en PostgreSQL desde el navegador.

### Sincronización en tiempo real

El hook **`useDeliveryRealtime`** (`hooks/use-delivery-realtime.ts`) suscribe cambios en tablas publicadas de Supabase (`orders`, `riders`, `payments`) y dispara un refetch de datos en pantalla. Este mecanismo es **solo lectura**: refleja cambios ya persistidos por el backend.

### Organización funcional por áreas

En lugar de módulos Angular clásicos, la aplicación agrupa funcionalidades por **rutas** y **componentes de sección**:

| Área funcional | Rutas principales (`app/`) | Componentes clave |
| :---- | :---- | :---- |
| Autenticación | `/login`, `/register`, `/verify-email`, `/auth/callback` | Flujo Supabase Auth con callback OAuth/email |
| Pools y membresía | `/pools`, `/pools/join`, `/pools/explore`, `/pools/[poolId]/admin` | **PoolWorkspace**, **PoolAdminWorkspace**, **PoolJoinRequestsSection** |
| Operación diaria | `/` (dashboard), `/map`, `/orders/history` | **OperationsDashboard**, **MapView**, **CreateOrderSheet** |
| Repartidores | `/riders`, `/riders/create`, `/rider/join` | **CreateRiderForm**, flujo de ingreso rider |
| Comercios | `/businesses/create`, `/profile` | **CreateBusinessForm**, **CommerceAppShell** |
| Efectivo y liquidaciones | Secciones dentro del admin del pool | **CashSettlementsPendingSection**, **PoolLiquidationsSection**, **PoolDailyCashCompensationSection**, **PoolPayoutSection** |
| Turnos | Panel de turnos en admin del pool | **PoolShiftsDayPanel**, **PoolShiftSlotsAdminSection** |
| Configuración del pool | Tabs de administración | **PoolConfigSummarySection**, **PoolCashLimitConfigSection**, **PoolHonorarioConfigSection**, **PoolDiscoveryConfigSection** |

### Capa de presentación

- **Layout raíz** (`app/layout.tsx`): inyecta la URL base de la API en runtime para entornos Docker/producción.
- **Middleware** (`app/middleware.ts`): protección de rutas autenticadas.
- **Componentes compartidos**: **PageHeader**, **CommerceAppNav**, **MapView**, badges de estado de pedidos y chips de rol (`PoolRoleBadge`).
- **Estilos**: Tailwind CSS + tokens de diseño en `styles/globals.css`.

### Flujo típico de una operación

1. El comercio autenticado accede al panel del pool.
2. Crea un pedido vía `POST /api/orders` (formulario **CreateOrderForm**).
3. El backend persiste y dispara planificación; Supabase Realtime notifica el cambio.
4. El dashboard y el mapa se actualizan sin polling agresivo.
5. Acciones de rendición o liquidación siguen el mismo patrón: REST para escribir, Realtime para refrescar vistas.

![Figura 9: Diagrama de bajo nivel del frontend web](figuras/figura-9-web.png)

---

## Frontend — Mobile

La aplicación móvil está dirigida al **repartidor**. Está implementada con **React Native** y **Expo Router** para navegación basada en archivos. Su diseño prioriza operación en calle: mapa, transiciones de estado de pedidos, turnos, rendición de efectivo y tolerancia parcial a pérdida de conectividad.

### Estructura del proyecto

| Directorio | Rol |
| :---- | :---- |
| `app/` | Rutas Expo Router (entry points de navegación) |
| `src/screens/` | Pantallas con lógica de presentación |
| `src/components/` | Componentes visuales del rider (mapa, sheets, modales) |
| `src/services/` | Clientes HTTP por dominio (`api.service`, `payment.service`, etc.) |
| `src/contexts/` | Estado global: auth, sync, push navigation |
| `src/offline/` | Cola persistente, motor de sincronización y caché local |
| `src/types/` y `src/utils/` | Modelos, formateo, geofence, plan de ruta |

### Capa de navegación (`app/`)

Rutas principales:

| Ruta | Pantalla | Función |
| :---- | :---- | :---- |
| `/` (`index.tsx`) | **PedidosScreen** | Hub operativo: mapa, pedidos activos, transiciones de estado |
| `/mis-turnos` | **MisTurnosScreen** | Turnos reservados y check-in |
| `/reservar-turno` | **ReservarTurnoScreen** | Reserva de slot en grilla del pool |
| `/mi-pool` | **MiPoolScreen** | Información del pool activo |
| `/explorar-pools` | **ExplorePoolsScreen** | Discovery geográfico de pools |
| `/join-pool`, `/completar-ingreso-pool` | Flujos de adhesión | Solicitud e ingreso al pool |
| `/mi-perfil`, `/datos-cobro` | Perfil y CBU | Datos personales y payout |

El layout raíz (`app/_layout.tsx`) anida proveedores globales:

```
SafeAreaProvider → AuthProvider → DeliverySyncProvider → PushNavigationProvider → Stack
```

### Capa de servicios

Cada servicio encapsula llamadas REST autenticadas con JWT de Supabase:

- **api.service** / **pedidosApi** — Listado y cambio de estado de pedidos.
- **repartidor.service** — Perfil, disponibilidad y ubicación GPS (`PATCH` periódico al backend).
- **payment.service** — Cobros, rendiciones y sugerencias de local para rendir.
- **shift.service** y **pool.service** — Turnos, reservas y datos del pool.
- **route.service** y **geocoding.service** — Instrucciones de navegación vía Geoapify.
- **auth.service** — Login/registro con Supabase Auth.
- **push-notification.service** — Registro de token FCM/APNs en el backend.

### Sincronización en tiempo real

**DeliverySyncContext** orquesta:

- Suscripción Supabase Realtime a cambios de pedidos y riders.
- Refetch al volver a foreground (`AppState`).
- Poll de respaldo cuando Realtime no está disponible.
- Integración con **NetInfo** para detectar conectividad.

Patrón idéntico al web: **escrituras solo vía API REST**; Realtime para reflejar estado persistido.

### Capa offline (`src/offline/`)

Modo degradado para hitos operativos críticos sin red. Documentado en detalle en [`mobile-offline-sync.md`](./mobile-offline-sync.md).

| Componente | Responsabilidad |
| :---- | :---- |
| **mutation-store** | Cola persistente en AsyncStorage |
| **sync-engine** | Flush FIFO con backoff y reconciliación HTTP |
| **order-cache** | Último listado exitoso de pedidos activos |
| **order-merge** | Fusión optimista local ↔ respuesta del servidor |
| **order-commands** | Fachada usada por **PedidosScreen** |
| **status-rank** | Transiciones permitidas offline |

Transiciones encolables offline:

- `ASSIGNED → IN_TRAVEL`
- `IN_TRAVEL → DELIVERED`
- Reporte de incidencia (snapshot optimista → `CANCELLED`)

**Fuera de alcance offline** (solo online): asignación automática, liquidación de efectivo, reserva de turnos, join a pool, registro de ubicación GPS continua.

La UI expone el estado offline mediante **OfflineSyncBanner** y **OfflineConflictModal** cuando el servidor rechaza una mutación encolada por conflicto de estado.

### Pantalla principal operativa (`PedidosScreen`)

Concentra la experiencia del rider en ruta:

- **RiderMapView** — Mapa con instrucciones turn-by-turn y plan de ruta consolidado.
- **RiderOrdersSheet** / **RiderDraggableSheet** — Listado de paradas pickup/delivery.
- **RiderInicioPanel** / **RiderIdleHome** — Estados sin pedidos activos.
- **RiderShiftTurnoCard** — Turno vigente y recordatorio de check-in.
- **ModalLiquidarEfectivo** — Flujo de rendición cuando se supera el tope de efectivo.
- **RiderDrawerMenu** — Acceso a turnos, pool, perfil y exploración.

Flujo de estados del pedido en mobile (alineado con backend):

| Estado backend | Etiqueta UI (ejemplo) |
| :---- | :---- |
| `ASSIGNED` | Aceptado / En retiro |
| `IN_TRAVEL` | En camino |
| `DELIVERED` | Entregado |

El rider **no acepta manualmente** pedidos: la asignación es automática por el optimizador; la app refleja la asignación vía Realtime y permite avanzar estados operativos.

![Figura 10: Diagrama de bajo nivel del frontend mobile](figuras/figura-10-mobile.png)

---

## Consideraciones transversales entre frontends

| Aspecto | Web | Mobile |
| :---- | :---- | :---- |
| Framework | Next.js + React | Expo + React Native |
| Autenticación | Supabase Auth (browser) | Supabase Auth (SDK nativo) |
| Escrituras | REST (`apiFetch`) | REST (`axios` vía services) |
| Tiempo real | `useDeliveryRealtime` | `DeliverySyncContext` + `supabase-realtime.service` |
| Mapas / rutas | Geoapify + **MapView** | Geoapify + **RiderMapView** |
| Offline | No implementado | Cola persistente + sync engine |
| Rol principal | Comercio / admin de pool | Repartidor |

Ambos frontends comparten convenciones de modelos (estados de pedido, roles, nomenclatura de pools) y el mismo contrato de API REST, lo que reduce divergencias funcionales entre plataformas.
