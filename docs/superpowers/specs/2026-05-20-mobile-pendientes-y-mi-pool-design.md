# Mobile: pendientes, Mi pool y disponibilidad híbrida

**Fecha:** 2026-05-20  
**Estado:** implementado (mayo 2026)  
**Alcance:** D — listado completo de pendientes mobile + pantalla Mi pool

## Objetivo

Cerrar el gap entre documentación/specs y la app Expo del rider: operativa de pool (disponibilidad, transparencia, incidencias, efectivo), hub **Mi pool** accesible desde Pedidos, y mejoras de realtime/push/onboarding/compliance/geocerca.

## Decisiones de producto (cerradas)

| Tema | Decisión |
|------|----------|
| Mi pool | Pantalla dedicada `/mi-pool`, botón desde `PedidosScreen` |
| CBU / cobro | Solo dentro de Mi pool; **sin** botón en home de pedidos |
| Disponibilidad | **Híbrido (3):** check-in → `available=true`; check-out/logout → `false`; switch en Mi pool para pausar |
| Alcance implementación | **D** — fases A–E del backlog + ítem 12 Mi pool |

## Arquitectura mobile

```text
AuthProvider → DeliverySyncProvider → PushNavigationProvider
  └─ PedidosScreen (home rider)
        ├─ /mis-turnos
        ├─ /mi-pool          ← hub pool + cobro + disponibilidad
        └─ /reservar-turno
```

Escritura: solo REST API. Lectura en vivo: Supabase (`orders`, `riders`; ampliar con `rider_shift_bookings` en fase C).

## Fase A — Operativa mínima

### A1. Disponibilidad híbrida

**Backend** (`RiderShiftBookingService`):

- `checkIn`: tras validaciones, `rider.setAvailable(true)` + `riderDao.merge`.
- `checkOut`: `rider.setAvailable(false)` si no quedan otros bookings con check-in activo en el mismo instante (política simple: siempre `false` al cerrar el booking actual; si el rider tiene otro slot solapado, re-evaluar en implementación — MVP: `false` en check-out del booking cerrado).

**Mobile:**

- `repartidorApi.patchAvailability(id, available)` → `PATCH /api/riders/{id}/availability`.
- `MiPoolScreen`: switch “Disponible para pedidos”, deshabilitado si `!pool_id` o `cash_settlement_blocked`.
- `MisTurnosScreen`: tras check-in/check-out exitoso, `recargarRepartidor()` (vía callback o context).
- Texto de estado: “En turno · disponible” / “En turno · pausado” / “Sin turno activo”.

### A2. Pantalla Mi pool

**Ruta:** `mobile/app/mi-pool.tsx` → `MiPoolScreen`.

**Datos:**

- `GET /api/pools/{poolId}` — nombre, `hourly_rate`, `operation_radius_meters`, centro.
- `GET /api/pools/{poolId}/terms` — reglamento (rider miembro).
- `GET /api/pools/{poolId}/payout-info` — CBU (migrar UI de `datos-cobro`).
- Perfil: `useAuth().repartidor` + `recargarRepartidor`.

**Secciones:** Pool · Reglamento (modal) · Estado operativo + switch · Datos de cobro.

### A3. PedidosScreen

- Fila de acciones: “Mis turnos” + “Mi pool” (eliminar “CBU / cobro”).
- Banner si `cash_settlement_blocked`: mensaje + `onPress` → `/mi-pool`.

## Fase B — UX rider

### B1. Cola PENDING read-only

- `pedidosApi.obtenerPendientesPool()` → `GET /api/orders/pending` (JWT filtra por pool del rider).
- Sección en `PedidosScreen`: “En preparación en el pool” — sin botón Aceptar; copy que explica auto-assign.

### B2. Incidencias con notas

- Reemplazar `Alert` por `Modal` con: picker de código + `TextInput` notas.
- `POST /api/orders/{id}/incidents` con `notes` no vacío opcional (mínimo 0 chars permitido por API).

### B3. Estados de turno en Mis turnos

- Badges: `NO_SHOW`, `late_cancel`, `COMPLETED`, check-in/out timestamps.
- Deshabilitar check-in en `NO_SHOW` / cancelados.

## Fase C — Realtime y push

### C1. Realtime `rider_shift_bookings`

- En `supabase-realtime.service.ts` o listener en `DeliverySyncProvider`: filtro `rider_id=eq.{id}`.
- `MisTurnosScreen` registra listener → refetch `myBookings` (debounce 2s).

### C2. Push al restaurar sesión

- Tras `cargarRepartidorSesion` exitoso en `AuthContext`, llamar `registerRiderPushToken()` (mismo que login).

## Fase D — Gobierno, geocerca, compliance

### D1. Geocerca en check-in

- Servicio mobile: `GET /api/public/pools/{poolId}/geo` (o coords de `PoolDTO` + radio).
- Antes de `checkIn`: validar distancia rider ↔ centro ≤ radio (tolerancia configurable en app, ej. 200m).
- Si falla: `Alert` con opción “Reintentar”; backend puede validar en fase 2.

### D2. Compliance in-app

- **Backend nuevo:** `GET /api/riders/me/compliance-events?limit=20` — eventos del rider autenticado.
- **Mobile:** sección “Avisos” en Mi pool (lista código + fecha).

### D3. Onboarding sin DEFAULT_POOL_ID

- `crearPerfilRepartidor`: `pool_id: null` (no `EXPO_PUBLIC_DEFAULT_POOL_ID`).
- Registro solo crea rider; join obligatorio vía invitación para operar en pool.

## Fase E — Opcionales

| Ítem | Enfoque |
|------|---------|
| Historial entregados | `GET /orders?riderId=` sin filtrar solo activos; pestaña o sección colapsable |
| Editar perfil | Pantalla o modal: `PUT /api/riders/{id}` teléfono, patente |
| ETA vs fin de slot | Hint en Mis turnos si booking activo y pedido con `estimated_ready_time` (solo lectura) |
| Deep link push SHIFT | Si `bookingId` en intent, scroll/highlight en Mis turnos |

## Fuera de alcance

- Preview honorarios / liquidaciones cerradas (web).
- Roster de comercios/riders para el rider (privacidad; requiere nuevo permiso).
- Pasarela de pagos.

## Criterios de aceptación (E2E)

1. Rider con pool: check-in → `available=true` → recibe assign si hay pedido READY.
2. Switch en Mi pool a `false` → deja de recibir assign hasta reactivar.
3. Mi pool muestra nombre del pool y permite guardar CBU sin ruta desde Pedidos.
4. `cash_settlement_blocked` visible en Pedidos y Mi pool.
5. PENDING visible sin acción de tomar pedido.
6. Incidencia con notas cancela pedido.
7. Reabrir app con sesión registra push token.
8. Registro nuevo rider sin pool hasta join.

## Verificación

```bash
cd api && mvn -q test -Dtest='*ShiftCheckIn*','*JoinPool*','*Incident*'
cd mobile && npx tsc --noEmit
```

Manual: rider demo — join → check-in → assign → Mi pool → liquidar / bloqueo.

## Referencias

- `documentacion/pool-operativa.md`, `turnos-planificacion.md`, `honorario.md`, `dinero-liquidacion.md`, `excepciones-pedido.md`, `realtime.md`, `notificaciones.md`, `auth-roles.md`
- Listado origen: pendientes mobile (mayo 2026)
