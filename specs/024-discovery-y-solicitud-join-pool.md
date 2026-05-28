# Spec 024 — Discovery de pools cercanos y solicitud de ingreso

**Estado:** ✅ implementado (v1 lista + distancia, sin mapa)  
**Docs:** [`discovery-y-join-pool.md`](../documentacion/discovery-y-join-pool.md) · [`gobierno-pool.md`](../documentacion/gobierno-pool.md) · [`auth-roles.md`](../documentacion/auth-roles.md)  
**Relacionado:** [003](./003-turnos-reservas-y-join-rider.md) (join rider + slots) · [014](./014-terminos-join-y-cumplimiento.md) (términos) · [016](./016-notificaciones-push-y-email.md) (avisos)

## Objetivo

Permitir que **comercios y repartidores sin pool** descubran pools **activos y cercanos**, envíen una **solicitud de ingreso**, y queden en el pool solo tras **aprobación del admin** (comercio creador/administrador del pool) o **rechazo automático** si el pool está lleno.

Complementa — **no reemplaza** — el flujo actual por **invitación con token** (join inmediato tras validaciones).

**Rider post-aprobación:** el admin aprueba → status `ACCEPTED` → el rider elige turnos en pantalla de completar ingreso → `APPROVED` + `pool_id`.

---

## Problema actual

| Actor | Hoy |
|-------|-----|
| Comercio sin pool | Solo puede unirse con link/token de invitación (`/pools/join`) |
| Rider sin pool | Solo puede pegar código/link en `PedidosScreen` |
| Admin | Debe generar y distribuir invitaciones manualmente |

**Consecuencia:** usuarios registrados quedan “varados” si no conocen a un admin de pool, aunque operen en la misma zona geográfica.

**Restricción explícita:** quien fue **expulsado por fraude** de un pool no debe poder reingresar vía discovery (ni vía invitación, salvo override admin — ver §5).

---

## Decisiones de producto (propuesta)

| # | Tema | Elección |
|---|------|----------|
| D1 | Modelo de alta | **Solicitud + aprobación admin** (no join instantáneo) |
| D2 | Coexistencia con invitación | **Sí** — invitación sigue siendo join directo; discovery es canal alternativo |
| D3 | Proximidad | Pool visible si distancia(solicitante, `pool.center`) ≤ `operation_radius_meters` |
| D4 | Punto del solicitante | Comercio: `business.latitude/longitude`. Rider: GPS reciente o última ubicación persistida; si no hay coords → listado vacío + copy para activar ubicación |
| D5 | Capacidad máxima | Nuevos campos opcionales `max_riders`, `max_businesses` en `Pool`; `null` = sin tope |
| D6 | Rechazo automático | Al crear solicitud, si cupo lleno → `status=AUTO_REJECTED` sin pasar por admin |
| D7 | Bloqueo por fraude | Flag persistido `pool_join_blocked` + motivo; no ve discovery ni puede solicitar |
| D8 | Expulsión operativa (no fraude) | **Puede** volver a solicitar (con cooldown opcional configurable, default 0) |
| D9 | Rider aprobado | Tras aprobar, flujo igual que join por invitación: elegir slots + términos ya aceptados en la solicitud |
| D10 | Privacidad | Discovery expone datos **públicos limitados** del pool (nombre, distancia, tarifa, cupos); no roster completo |
| D11 | Opt-in del pool | `pools.open_for_requests` (default `true` en propuesta; admin puede cerrar solicitudes) |

---

## Estados y flujo

```mermaid
stateDiagram-v2
  [*] --> SinPool: registro OK
  SinPool --> Explorando: elegible
  Explorando --> SolicitudPendiente: POST join-request
  SolicitudPendiente --> Miembro: admin APPROVED
  SolicitudPendiente --> Rechazado: admin REJECTED
  SolicitudPendiente --> Rechazado: AUTO_REJECTED cupo
  SolicitudPendiente --> SinPool: solicitante CANCELLED
  Rechazado --> Explorando: cooldown OK
  Miembro --> SinPool: leave / remove
  SinPool --> Bloqueado: expulsion fraude
  Bloqueado --> [*]: sin discovery
```

```mermaid
sequenceDiagram
  participant U as Solicitante
  participant API as Backend
  participant A as Admin pool

  U->>API: GET /pools/discover?lat&lon
  API-->>U: pools cercanos + cupo + solicitud previa
  U->>API: POST /pools/{id}/join-requests
  alt cupo lleno
    API-->>U: 201 AUTO_REJECTED
  else cupo disponible
    API-->>U: 201 PENDING
    API->>A: notificación nueva solicitud
    A->>API: PATCH .../join-requests/{rid} APPROVED
    API->>API: vincular pool_id + términos + slots rider
    API-->>U: push solicitud aprobada
  end
```

---

## Modelo de datos

### Migración sugerida `V007__pool_discovery_join_requests.sql`

**Tabla `pool_join_requests`**

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | BIGSERIAL PK | |
| `pool_id` | BIGINT FK | |
| `requester_type` | VARCHAR | `RIDER` \| `BUSINESS` |
| `rider_id` | BIGINT NULL FK | XOR con business |
| `business_id` | BIGINT NULL FK | |
| `status` | VARCHAR | `PENDING`, `APPROVED`, `REJECTED`, `AUTO_REJECTED`, `CANCELLED`, `EXPIRED` |
| `message` | TEXT NULL | opcional del solicitante |
| `terms_version` | VARCHAR | versión aceptada al solicitar |
| `terms_accepted_at` | TIMESTAMP | |
| `reservation_requests_json` | TEXT NULL | solo riders: slots elegidos en solicitud (opcional fase 1) |
| `rejection_reason` | VARCHAR NULL | `CAPACITY`, `ADMIN`, `GEOFENCE`, `FRAUD_POLICY`, … |
| `resolved_by_auth_user_id` | VARCHAR NULL | admin que resolvió |
| `created_at` | TIMESTAMP | |
| `resolved_at` | TIMESTAMP NULL | |
| `expires_at` | TIMESTAMP NULL | opcional: solicitudes PENDING expiran a los N días |

Índice único parcial: **una solicitud `PENDING` por (pool, requester)**.

**Campos nuevos en `pools`**

| Columna | Tipo | Default |
|---------|------|---------|
| `open_for_requests` | BOOLEAN | `true` |
| `max_riders` | INT NULL | sin tope |
| `max_businesses` | INT NULL | sin tope |

**Campos nuevos en `riders` / `businesses`**

| Columna | Tipo | Notas |
|---------|------|-------|
| `pool_join_blocked` | BOOLEAN | default `false` |
| `pool_join_blocked_reason` | VARCHAR NULL | ej. `FRAUD_REMOVAL` |
| `pool_join_blocked_at` | TIMESTAMP NULL | |
| `pool_join_blocked_pool_id` | BIGINT NULL | pool origen (informativo) |

**Evento de compliance (opcional pero recomendado)**

- `ComplianceEventCode.POOL_REMOVAL_FRAUD` al expulsar con motivo fraude.
- `PoolService.removeRiderFromPool` / `removeBusinessFromPool` aceptan `removal_reason` enum: `VOLUNTARY`, `OPERATIONAL`, `FRAUD`.

---

## API (propuesta)

### Discovery (JWT requerido)

| Método | Ruta | Quién | Respuesta |
|--------|------|-------|-----------|
| `GET` | `/api/pools/discover?lat=&lon=&radius_m=` | Rider o comercio **sin pool**, no bloqueado | Lista `PoolDiscoveryCardDTO[]` |
| `GET` | `/api/pools/discover/me` | Igual; backend infiere coords del perfil | Idem |

**`PoolDiscoveryCardDTO`** (campos mínimos):

```json
{
  "pool_id": 1,
  "name": "Pool Centro",
  "distance_meters": 820,
  "operation_radius_meters": 5000,
  "hourly_rate": 3500.00,
  "member_counts": { "riders": 4, "businesses": 3 },
  "capacity": { "max_riders": 10, "max_businesses": 8, "riders_open": 6, "businesses_open": 5 },
  "open_for_requests": true,
  "my_request": { "id": 12, "status": "PENDING", "created_at": "..." }
}
```

Filtros backend:

- `pool.active = true`
- `pool.open_for_requests = true`
- centro + radio definidos
- distancia ≤ `operation_radius_meters` (o `radius_m` del query si menor)
- excluir pools donde el solicitante ya es miembro
- no listar pools donde tiene `pool_join_blocked` originado (opcional: ocultar solo ese pool vs global)

### Solicitudes

| Método | Ruta | Body / acción |
|--------|------|----------------|
| `POST` | `/api/pools/{id}/join-requests` | `{ message?, terms_version, terms_accepted, reservation_requests? }` |
| `GET` | `/api/pools/{id}/join-requests` | Admin: listar pendientes + recientes |
| `GET` | `/api/me/join-requests` | Solicitante: historial propio |
| `PATCH` | `/api/pools/{id}/join-requests/{reqId}` | Admin: `{ status: APPROVED \| REJECTED, rejection_reason? }` |
| `DELETE` | `/api/pools/{id}/join-requests/{reqId}` | Solicitante: cancelar si `PENDING` |

**Validaciones en `POST`:**

1. Solicitante sin `pool_id`.
2. `pool_join_blocked = false`.
3. Comercio dentro de geocerca del pool (`assertCoordinatesInsidePoolGeofence`).
4. Rider dentro de geocerca si tiene coords (si no, 400 con mensaje).
5. Comercio no puede ser admin de otro pool (regla existente).
6. Términos aceptados = versión actual del pool.
7. Sin otra solicitud `PENDING` al mismo pool.
8. Si cupo lleno → crear con `AUTO_REJECTED` (201) o 409 según preferencia UX (**recomendación:** 201 + status para que la UI muestre feedback claro).

**En `APPROVED`:**

- Revalidar cupo y geocerca (race-safe con lock o `SELECT FOR UPDATE` del pool).
- Comercio: `business.setPool(pool)` (igual join actual).
- Rider: si `reservation_requests` vacío → 409 “elegí turnos”; si presente → `shiftReservationService.reserveAllForJoin` + `rider.setPool(pool)`.
- Registrar términos (`PoolTermsAcceptance`).
- Publicar `PoolPlanningTriggerEvent`.

### Expulsión con motivo (extensión)

| Método | Cambio |
|--------|--------|
| `DELETE /api/pools/{id}/riders/{riderId}` | Query/body: `removal_reason=FRAUD\|OPERATIONAL\|VOLUNTARY` |
| Idem business | |

Si `FRAUD` → set `pool_join_blocked=true` en el miembro expulsado.

---

## UI

### Mobile (rider)

| Pantalla | Contenido |
|----------|-----------|
| **`/explorar-pools`** (nueva) | Mapa/lista de pools cercanos; distancia; badge “Cupos disponibles” / “Lleno”; CTA “Solicitar ingreso” |
| **`PedidosScreen`** (sin pool) | Reemplazar solo-input de token por: “Explorar pools cercanos” + “Tengo un código de invitación” (secundario) |
| **Detalle pool** | Nombre, radio, tarifa horaria, cupos, reglamento (preview), checkbox términos, mensaje opcional, enviar solicitud |
| **Estado solicitud** | Banner: pendiente / aprobada / rechazada; si aprobada rider → flujo slots si no se enviaron en la solicitud |

### Web comercio

| Pantalla | Contenido |
|----------|-----------|
| **`/pools/explore`** | Misma lógica que mobile; selector de comercio si el usuario tiene varios |
| **`/pools/join`** | Se mantiene para invitación por token |

### Web admin pool

| Sección | Contenido |
|---------|-----------|
| **Solicitudes de ingreso** en `PoolWorkspace` | Tabla: tipo, nombre, distancia, mensaje, fecha; Aprobar / Rechazar |
| **Config pool** | Toggles: `open_for_requests`; inputs `max_riders`, `max_businesses` |
| **Expulsar miembro** | Modal con motivo: operativo vs fraude |

---

## Elegibilidad: quién puede ver discovery

| Condición | ¿Puede explorar/solicitar? |
|-----------|----------------------------|
| `pool_id IS NULL` | ✅ |
| `pool_join_blocked = true` (fraude) | ❌ — pantalla explicativa |
| Admin de otro pool (comercio) | ❌ — regla existente |
| Ya miembro de un pool | ❌ — redirigir a “Mi pool” |
| Salió voluntariamente / expulsión operativa | ✅ (cooldown opcional) |
| Invitación directa con token | ✅ vía flujo actual, **sin** pasar por solicitud |

---

## Notificaciones (spec 016)

| Evento | Destinatario |
|--------|--------------|
| Solicitud creada | Admin del pool (push + email opcional) |
| Aprobada / rechazada | Solicitante |
| Auto-rechazada por cupo | Solicitante (in-app) |

---

## Criterios de aceptación

| ID | Criterio |
|----|----------|
| D1 | Comercio sin pool ve pools activos dentro del radio operativo, ordenados por distancia. |
| D2 | Rider sin pool con GPS ve el mismo listado; sin coords recibe mensaje accionable. |
| D3 | Solicitud con cupo → `PENDING`; admin aprueba → miembro en pool con términos registrados. |
| D4 | Solicitud con pool lleno → `AUTO_REJECTED` sin intervención admin. |
| D5 | Rider con `pool_join_blocked` por fraude → discovery devuelve 403 o lista vacía + banner. |
| D6 | Expulsión con motivo `FRAUD` setea bloqueo; expulsión `OPERATIONAL` no bloquea. |
| D7 | Invitación por token sigue funcionando (regresión `RiderJoinPoolIntegrationTest`). |
| D8 | Comercio fuera de geocerca no puede solicitar (409). |
| D9 | Dos solicitudes PENDING al mismo pool → 409. |
| D10 | Admin cierra `open_for_requests` → pool no aparece en discovery. |

### Tests sugeridos

- `PoolDiscoveryIntegrationTest` — proximidad, filtros, bloqueo fraude.
- `PoolJoinRequestIntegrationTest` — pending, approve, auto-reject, cancel.
- `PoolJoinRequestRiderSlotsIntegrationTest` — rider con reservas en aprobación.
- Regresión: `RiderJoinPoolIntegrationTest`, `PoolMembershipIntegrationTest`.

---

## Fuera de alcance (v1)

- Marketplace bidireccional (“el pool invita al rider que exploró”).
- Chat entre solicitante y admin.
- Pago / fee por ingreso al pool.
- Discovery sin autenticación (mapa público anónimo).
- NEAREST / scoring de “mejor pool” más allá de distancia + cupos.
- Rejoin automático a pool anterior tras expulsión operativa.

---

## Dependencias

| Spec / doc | Motivo |
|------------|--------|
| 003 | Reserva de slots al aprobar rider |
| 014 | Términos obligatorios |
| 016 | Notificaciones admin/solicitante |
| `gobierno-pool.md` | Actualizar §2–3 con discovery + motivos de baja |

---

## Commits sugeridos (cuando se implemente)

```text
feat(spec-024): modelo pool_join_requests y flags capacidad/bloqueo
feat(spec-024): API discover + solicitudes + aprobación admin
feat(spec-024): UI explorar pools mobile + web comercio
feat(spec-024): bandeja solicitudes admin + expulsión con motivo fraude
test(spec-024): integración discovery y join requests
docs: spec 024 discovery y solicitud de join a pool
```

---

*Propuesta — mayo 2026. Extiende el modelo pull de onboarding sin eliminar invitaciones push.*
