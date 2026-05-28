# Soporte offline en la app mobile — implementación actual

Documento de referencia del **modo degradado sin conectividad** en la app del repartidor (`mobile/`). Describe **solo lo que está implementado** en el repositorio (mayo 2026).

**Objetivo:** que el rider pueda **registrar hitos operativos críticos** (iniciar viaje, marcar entregado, reportar incidencia) aunque la red falle, y que el sistema **reconcilie** con el backend al reconectar, respetando las reglas de `OrderService`.

**Decisiones de producto:** asignación **siempre automática** (el rider no acepta pedidos offline); escrituras **solo vía API**; transiciones validadas en backend. El backend sigue siendo **fuente de verdad** — el mobile no escribe directo en Supabase.

**Spec de origen:** [`specs/019-mobile-offline-sync.md`](../specs/019-mobile-offline-sync.md).

---

## 1. Alcance

### 1.1 Implementado

| Capacidad | Detalle |
|-----------|---------|
| Cola de mutaciones persistente | AsyncStorage, tipos `ORDER_STATUS` y `ORDER_INCIDENT` |
| Transiciones encolables | `ASSIGNED → IN_TRAVEL`, `IN_TRAVEL → DELIVERED`, reporte de incidencia |
| Snapshot optimista | UI actualizada al instante; merge con servidor al refetch |
| Caché de pedidos activos | Último `GET` exitoso persistido para lectura offline |
| Motor de sync | Flush FIFO, backoff, reconciliación HTTP, manejo de conflictos |
| Integración en pantalla | `PedidosScreen` + banner + modal de conflicto |
| Orquestación global | `DeliverySyncContext` (NetInfo, Realtime, AppState, poll fallback) |
| Caché de perfil rider | AsyncStorage en `AuthContext` si falla la API al cargar sesión |
| Registro pendiente | `pending-registration` si el signup requiere confirmación de email |
| Tests Jest | Cola, engine, merge, commands, error-classifier, status-rank |

### 1.2 No implementado

| Capacidad | Notas |
|-----------|-------|
| `RIDER_LOCATION` offline | GPS sigue enviándose solo online (`location.service`) |
| Check-in / check-out de turnos offline | Solo online |
| Modo `degraded` | Tipo definido en `types.ts`; NetInfo solo mapea `online` / `offline` |
| `resumeAfterAuth()` | Método en el engine; no conectado al flujo de re-login tras 401 |
| Caché persistente de pool / turnos | `query-cache` es en memoria (TTL ~45 s), no sobrevive al cierre de app |
| Cambios backend (idempotency header, batch) | No hay soporte server-side adicional |
| Leyenda “Mapa sin conexión” | Mapa usa GPS local; sin indicador offline dedicado |

### 1.3 Solo online (por diseño)

Assign, liquidación de efectivo, join pool, reservar turnos, payout CBU, registro de push token.

---

## 2. Módulos y archivos

```
mobile/src/offline/
├── types.ts              # OfflineMutation, estados, límites, STORAGE_KEYS
├── status-rank.ts        # Transiciones permitidas y orden de estados
├── mutation-store.ts     # Cola persistente en AsyncStorage
├── order-cache.ts        # Caché del listado de pedidos activos
├── order-merge.ts        # Merge servidor ↔ snapshots locales
├── error-classifier.ts   # Clasificación de respuestas HTTP
├── connectivity.ts       # NetInfo → ConnectivityMode
├── sync-engine.ts        # OfflineSyncEngine (flush, reconciliación)
├── order-commands.ts     # OrderCommandService (fachada para PedidosScreen)
├── rider-profile-cache.ts
└── index.ts

mobile/src/contexts/DeliverySyncContext.tsx   # Orquestación + hooks
mobile/src/components/OfflineSyncBanner.tsx
mobile/src/components/OfflineConflictModal.tsx
mobile/src/screens/PedidosScreen.tsx          # Integración principal
mobile/app/_layout.tsx                          # DeliverySyncProvider
```

Transporte HTTP sin cambios: `mobile/src/services/api.service.ts` (`pedidosApi`).

---

## 3. Mutaciones y transiciones

### 3.1 Tipos de mutación

| Tipo | API | Efecto |
|------|-----|--------|
| `ORDER_STATUS` | `PATCH /orders/{id}/status` | Cambio de estado del pedido |
| `ORDER_INCIDENT` | `POST /orders/{id}/incidents` | Incidencia; snapshot optimista → `CANCELLED` |

### 3.2 Transiciones locales permitidas

Definidas en `status-rank.ts`:

- `ASSIGNED → IN_TRAVEL`
- `IN_TRAVEL → DELIVERED`
- Incidencia solo desde `ASSIGNED` o `IN_TRAVEL`

### 3.3 Modelo `OfflineMutation`

| Campo | Descripción |
|-------|-------------|
| `id` | UUID v4 |
| `type` | `ORDER_STATUS` \| `ORDER_INCIDENT` |
| `orderId` | ID del pedido |
| `payload` | `{ status }` o `{ code, notes }` |
| `clientSequence` | Contador monótono por `orderId` |
| `createdAt` | ISO datetime del dispositivo |
| `expectedStatusBefore` | Estado local al encolar |
| `attempts` | Reintentos de flush |
| `lastError` | Último error |
| `state` | `pending` \| `in_flight` \| `acked` \| `conflict` \| `superseded` |

Al reiniciar la app, mutaciones `in_flight` se recuperan como `pending`.

---

## 4. Flujo de una acción del rider

```
Tap en PedidosScreen
        │
        ▼
OrderCommandService.transitionStatus / reportIncident
        │
        ├─ online ──► PATCH/POST directo
        │             ├─ OK → snapshot servidor, queued: false
        │             └─ error de red → encolar (igual que offline)
        │
        └─ offline ──► encolar mutación + snapshot optimista
                         │
                         ▼
                    UI actualizada (chip "Pendiente de envío")
                         │
                         ▼
                    Si hay red (no offline) → flush inmediato
                         │
                         ▼
                    OfflineSyncEngine.flush() al reconectar
```

### 4.1 Disparo de flush

`OfflineSyncEngine.flush()` se ejecuta cuando:

1. NetInfo pasa de no-online a `online`
2. La app vuelve a `active` (foreground) y hay red
3. Supabase Realtime se reconecta (`connected`)
4. Se encola una mutación y `connectivity !== offline`
5. Timer de backoff mientras hay `pending` y red
6. El usuario pulsa **Reintentar** en `OfflineSyncBanner`

Un mutex interno evita flushes concurrentes. No se flusha si `connectivity === 'offline'`, no hay `riderId`, o la cola está pausada (401).

### 4.2 Orden de procesamiento

1. Cargar cola desde AsyncStorage
2. Filtrar `pending` e `in_flight`
3. Ordenar por `createdAt` ASC, desempate `clientSequence` ASC
4. Por cada mutación: marcar `in_flight` → HTTP → clasificar resultado
5. Si un `ORDER_STATUS → IN_TRAVEL` termina en conflicto o pausa, se **bloquea** ese `orderId` en la pasada actual

### 4.3 Post-flush

1. Poda mutaciones `acked` / `superseded` con más de 24 h
2. `GET` pedidos activos del rider (best effort)
3. Merge con snapshots (§8)
4. Persistir caché de pedidos
5. Notificar listeners (`onOrdersMerged` → `PedidosScreen` recarga)
6. Si se acked un `DELIVERED`, `onDeliveredAcked` → `recargarRepartidor()` (saldo efectivo)

---

## 5. Almacenamiento local

### 5.1 Claves AsyncStorage

| Clave | Contenido |
|-------|-----------|
| `@dp/offline/mutations/v1` | Array JSON de `OfflineMutation` |
| `@dp/offline/orders/cache/v1` | Último listado de pedidos activos |
| `@dp/offline/sync/meta/v1` | `{ lastFlushAt, lastFlushError, schemaVersion }` |
| `@dp/offline/rider-profile/v1` | Perfil del repartidor (caché de sesión) |
| `@deliverypool:pending-rider-registration` | Datos de registro pendientes |

### 5.2 Límites

| Límite | Valor |
|--------|-------|
| Mutaciones pending máximas | 50 (`MAX_PENDING_MUTATIONS`) → `QueueFullError` |
| Retención `acked` / `superseded` | 24 h (`ACKED_RETENTION_MS`) |
| Backoff entre reintentos | 2 s, 5 s, 15 s, 60 s (`BACKOFF_MS`) |
| Schema version | 1 |

Los snapshots optimistas viven **en memoria** dentro de `OfflineSyncEngine`; al reiniciar se reconstruyen desde caché de pedidos + mutaciones pending.

---

## 6. Conectividad

`connectivity.ts` usa `@react-native-community/netinfo`:

- `offline` — sin conexión o `isInternetReachable === false`
- `online` — en cualquier otro caso

`DeliverySyncContext` suscribe NetInfo, actualiza el engine y expone el estado vía `useOfflineSync()`.

---

## 7. OrderCommandService

Fachada usada por `PedidosScreen` (no llamar `pedidosApi` directamente para transiciones/incidencias):

```typescript
await orderCommandService.transitionStatus(currentOrder, OrderStatus.IN_TRAVEL);
await orderCommandService.transitionStatus(currentOrder, OrderStatus.DELIVERED);
await orderCommandService.reportIncident(currentOrder, code, notes);
```

Comportamiento:

- **Online:** intenta API directa; si falla por red (`ERR_NETWORK`, `ECONNABORTED`, sin `response`), encola
- **Offline:** encola siempre
- Devuelve `{ order, queued, mutationId? }` con snapshot optimista

---

## 8. Merge lectura servidor ↔ local

`mergeOrdersWithSnapshots()` en `order-merge.ts`:

- Por cada pedido del servidor con mutaciones pending: muestra `max(serverStatus, _localStatus)` según ranking operativo
- Pedidos solo en snapshot local (pending, no en servidor): se mantienen visibles
- Campos auxiliares en UI: `_localStatus`, `_pendingMutations`, `_syncPendingDelivered`

Ranking: `PENDING < READY < ASSIGNED < IN_TRAVEL < DELIVERED < CANCELLED`.

En `PedidosScreen.cargarPedidos()`:

- Si offline → lee caché + merge
- Si online → fetch API + merge + persistir caché
- Si error de red → fallback a caché si existe

---

## 9. Reconciliación y errores

Implementado en `error-classifier.ts` y aplicado por `OfflineSyncEngine.applyOutcome()`:

| Resultado | Acción |
|-----------|--------|
| 2xx | `acked`; actualizar snapshot con respuesta servidor |
| Error de red / timeout | `pending` + incrementar `attempts` + backoff |
| 401 | `pause` — pausa toda la cola; mensaje “Sesión expirada…” |
| 404 | `conflict` — pedido no disponible |
| 409 | `conflict` — mensaje del servidor |
| 400 con pedido del servidor | Reconciliar: si el servidor ya está en el estado deseado o más adelante → `ack`; si cancelado / otro rider → `conflict` |

### 9.1 Incidencia vs DELIVERED encolados

Si se ack una incidencia, mutaciones `ORDER_STATUS → DELIVERED` pending del mismo pedido pasan a `superseded` (`discardSupersededDelivered` / `supersedePendingDeliveredForOrder`).

### 9.2 Bloqueo por pedido

Si falla permanentemente un `IN_TRAVEL` (conflicto o pausa), ese `orderId` no se procesa más en la pasada de flush actual.

---

## 10. DeliverySyncContext

Provider global que combina:

| Responsabilidad | Implementación |
|-----------------|----------------|
| Realtime Supabase | `subscribeDeliveryRealtime` — refresco de pedidos, perfil, turnos |
| Fallback poll | Cada 30 s si Realtime desconectado o no configurado |
| Offline sync | Listeners del engine: pending count, flushing, errores, conflictos |
| Flush automático | NetInfo online, AppState active, Realtime connected |
| Hooks | `useDeliverySync`, `useOfflineSync`, `useDeliveryRealtimeStatus` |

---

## 11. Experiencia de usuario

### 11.1 Componentes

| Componente | Comportamiento |
|------------|----------------|
| `OfflineSyncBanner` | “Sin conexión”, contador de pendientes, “Sincronizando…”, error + Reintentar |
| `OfflineConflictModal` | Primer conflicto en cola; “Entendido” → dismiss + refetch |
| Chip en tarjeta | “Pendiente de envío” si `_pendingMutations > 0` |
| Label de estado | “Entregado (pendiente de sync)” si `_syncPendingDelivered` |

### 11.2 Acciones en PedidosScreen

- **Iniciar entrega** (`IN_TRAVEL`) — vía `orderCommandService`
- **Confirmar entrega** (`DELIVERED`) — vía `orderCommandService`; al ack se quita de la lista
- **Reportar incidencia** — vía `orderCommandService`
- Cola llena → `Alert` con mensaje de `QueueFullError`

---

## 12. Cachés auxiliares (lectura)

| Mecanismo | Uso | Persistencia |
|-----------|-----|--------------|
| `rider-profile-cache` | Perfil en `AuthContext` si falla red al cargar sesión | AsyncStorage |
| `pending-registration` | Registro con confirmación de email pendiente | AsyncStorage |
| `query-cache` | Pool, turnos, compliance en `MiPoolScreen`, `MisTurnosScreen`, etc. | Memoria, TTL 45 s |

Estos mecanismos **no** encolan escrituras; mejoran lectura con red inestable o datos recién visitados.

---

## 13. Tests automatizados

Ubicación: `mobile/__tests__/`

| Archivo | Cubre |
|---------|-------|
| `offline-mutation-store.test.ts` | Encolar, límites, secuencias, superseded |
| `offline-sync-engine.test.ts` | Flush FIFO, reconciliación 400, conflictos, backoff, pausa 401 |
| `order-commands.test.ts` | Encolado offline, directo online |
| `order-merge.test.ts` | Merge con snapshots pending |
| `error-classifier.test.ts` | Clasificación HTTP |
| `status-rank.test.ts` | Transiciones permitidas |
| `rider-profile-cache.test.ts` | Persistencia de perfil |

Ejecutar: `npm test` en `mobile/`.

---

## 14. Casos de prueba manual sugeridos

1. Modo avión con pedido `ASSIGNED` → `IN_TRAVEL` → `DELIVERED` → reconectar → estados visibles en web.
2. `IN_TRAVEL` offline + reassign/cancel en web → al reconectar, modal de conflicto.
3. Kill app con cola pending → reopen → flush automático al reconectar.
4. Túnel corto con red → acción online directa sin encolar.
5. 50+ acciones sin sync → bloqueo con “Sincronizá antes de continuar”.

---

## 15. Limitaciones conocidas

1. **Cobro CASH en DELIVERED** ocurre en servidor al ack — el saldo de efectivo no se actualiza hasta flush exitoso (`recargarRepartidor` tras ack).
2. **401 durante offline prolongado** pausa la cola; re-login no llama `resumeAfterAuth()` automáticamente.
3. **Snapshots en memoria** — tras kill de app, la UI se reconstruye desde caché + cola, no desde snapshot previo en disco.
4. **Sin telemetría estructurada** — errores van a consola / estado UI, no a un servicio de observabilidad.
5. **Pool / turnos** no operan offline real más allá del caché en memoria de la sesión.

---

## 16. Diagrama de flujo

```mermaid
flowchart TD
  A[Tap rider] --> B[OrderCommandService]
  B --> C{¿Online y API OK?}
  C -->|Sí| D[Snapshot servidor]
  C -->|No| E[Encolar + snapshot optimista]
  E --> F{¿Red?}
  F -->|offline| G[Banner sin conexión]
  F -->|online| H[flush]
  G --> I[NetInfo online / App active / Realtime]
  I --> H
  H --> J[HTTP por mutación FIFO]
  J --> K{Resultado}
  K -->|2xx| L[acked + refetch + merge]
  K -->|400| M[reconciliar GET]
  K -->|red| N[backoff]
  M --> L
  M --> O[conflict modal]
  L --> P[onOrdersChange]
```

---

## 17. Referencias de código

| Área | Ubicación |
|------|-----------|
| Pantalla rider | `mobile/src/screens/PedidosScreen.tsx` |
| API pedidos | `mobile/src/services/api.service.ts` |
| Sync global | `mobile/src/contexts/DeliverySyncContext.tsx` |
| Realtime | `mobile/src/services/supabase-realtime.service.ts` |
| Reglas estado backend | `api/.../OrderService.java` |
| Incidencias backend | `api/.../OrderIncidentService.java` |

---

## 18. Relación con otros documentos

| Documento | Relación |
|-----------|----------|
| [`realtime.md`](./realtime.md) | Realtime = lectura; cola offline = escritura diferida |
| [`optimizador.md`](./optimizador.md) | Planning en servidor; offline no dispara assign |
| [`excepciones-pedido.md`](./excepciones-pedido.md) | Incidencias encolables; cancelación definitiva en servidor |
| [`mobile-pendientes.md`](./mobile-pendientes.md) | Estado general de pendientes mobile |

---

*Última actualización: mayo 2026 — refleja fases A + B implementadas (cola de pedidos, incidencias, UI, tests).*
