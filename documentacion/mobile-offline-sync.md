# Soporte offline en la app mobile — cola de mutaciones y reconciliación

Documento de diseño para el **modo degradado sin conectividad** en la app del repartidor (`mobile/`). Objetivo: que el rider pueda **registrar hitos operativos críticos** (iniciar viaje, marcar entregado, reportar incidencia) aunque la red falle momentáneamente, y que el sistema **reconcilie** con el backend cuando vuelva la conexión, sin romper las reglas de negocio que hoy viven en `OrderService`.

**Lectura recomendada:** §12 describe el flujo completo tal como debería implementarse; §4–§8 son políticas y límites; §11 integración con realtime existente.

**Decisiones de producto vinculadas:** asignación **siempre automática** (`pool-operativa.md` — el rider **no** acepta pedidos offline); escrituras **solo vía API** (`realtime.md`); transiciones validadas en backend (`OrderService.assertTransition`). User story del informe 3er ciclo: *“continuar registrando estados aún sin conexión”*.

**Estado actual (mayo 2026):** implementado (fases A + B). `DeliverySyncContext` + módulo `mobile/src/offline/` con cola AsyncStorage, flush y UI en `PedidosScreen`.

---

## 1. Contexto en DeliveryPool

Según el código mobile actual:

| Componente | Rol hoy |
|------------|---------|
| `PedidosScreen.tsx` | Flujo principal: lista pedidos activos, botones IN_TRAVEL / DELIVERED, incidencias, mapa. |
| `pedidosApi` (`api.service.ts`) | `PATCH /orders/{id}/status`, `POST /orders/{id}/incidents` — **sin reintento persistente**. |
| `DeliverySyncContext` | Realtime Supabase + fallback poll cada 30 s para **refrescar lecturas**. |
| `location.service` + `repartidor.service` | GPS continuo → `PATCH /riders/{id}/location` — se pierde si falla la red. |
| `AsyncStorage` | Usado en registro pendiente, caché geocoding; **no hay cola de comandos**. |

El backend sigue siendo **fuente de verdad**: `OrderService.setStatus` valida transiciones (`ASSIGNED → IN_TRAVEL → DELIVERED`), aplica cobro CASH al entregar, y dispara replanificación. El mobile **no debe** escribir directo en Supabase.

El informe académico (3er ciclo, § *Manejo de desconexiones temporales*) pide explícitamente este comportamiento; la sección figura como TODO en el documento entregable.

---

## 2. Problema que resolvemos

| Síntoma | Riesgo |
|---------|--------|
| Túnel, edificio, zona sin datos | El rider marca “Entregado” → error → **pierde el hito** o repite la acción. |
| Latencia alta / timeout axios (15 s) | UX bloqueada; el comercio no ve avance en tiempo real. |
| App en background sin red | Push de asignación llega tarde; al volver, estado local desactualizado. |
| Reintento naive (mismo PATCH N veces) | Transición inválida si el servidor ya avanzó (`409` / 400). |

Queremos un **sistema de soporte offline** que:

1. Acepte acciones del rider **inmediatamente** en UI (optimistic).
2. Persista comandos en disco hasta confirmación del servidor.
3. Reintente de forma **ordenada y segura** al reconectar.
4. **Reconcilie** estado local vs servidor sin confundir al usuario.

No pretendemos operar el pool completo sin internet (asignaciones, liquidaciones, join): solo el **subconjunto crítico del rider en ruta**.

---

## 3. Objetivos de diseño

1. **Durabilidad:** ninguna acción encolada se pierde al cerrar la app (AsyncStorage + opcional SQLite si crece el volumen).
2. **Orden por pedido:** mutaciones del mismo `orderId` se aplican en orden FIFO (IN_TRAVEL antes de DELIVERED).
3. **Idempotencia pragmática:** reintentos no deben romper si el servidor ya aplicó el cambio (ver §9).
4. **Separación lectura/escritura:** el cache local de pedidos es **hint**; tras sync exitoso se refresca desde API.
5. **Transparencia:** badge “Sin conexión · 2 cambios pendientes” y detalle por pedido.
6. **Acotado al rol rider:** no encolar assign, cancel admin, liquidación de pool, etc.
7. **Observabilidad:** log estructurado de flush, fallos permanentes y conflictos.

---

## 4. Conceptos: mutaciones, snapshot optimista y motor de sync

### 4.1 Mutación offline (`OfflineMutation`)

Unidad atómica encolada. Campos propuestos:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | UUID v4 | Clave única del intento (cliente). |
| `type` | enum | Ver §5. |
| `orderId` | number? | Obligatorio para mutaciones de pedido. |
| `payload` | JSON | Cuerpo mínimo del comando (status, incident code, etc.). |
| `clientSequence` | number | Contador monótono por `orderId` (orden relativo). |
| `createdAt` | ISO datetime | Cuándo el rider tocó el botón (**hora del dispositivo**). |
| `expectedStatusBefore` | enum? | Estado local que el rider veía al encolar (validación optimista). |
| `attempts` | number | Reintentos de flush. |
| `lastError` | string? | Último error HTTP / red. |
| `state` | enum | `pending` \| `in_flight` \| `acked` \| `failed` \| `conflict`. |

### 4.2 Snapshot optimista local

Paralelo a la cola, un mapa en memoria + disco:

```
orderSnapshots: Record<orderId, PedidoResponse & { _localStatus?: OrderStatus; _pendingMutations: number }>
```

Reglas:

- Al encolar `IN_TRAVEL`, la UI muestra IN_TRAVEL **de inmediato** (`_localStatus`).
- Tras `acked`, se reemplaza con respuesta del servidor y se limpia `_localStatus`.
- Si el servidor devuelve otro estado en reconciliación, prevalece servidor salvo conflicto explícito (§9).

### 4.3 Estados de conectividad (`ConnectivityMode`)

Integrado con `DeliverySyncContext` y `@react-native-community/netinfo`:

| Modo | Criterio | Comportamiento |
|------|----------|----------------|
| `online` | NetInfo connected + último PATCH OK reciente | Flush agresivo; realtime activo. |
| `degraded` | Red “connected” pero timeouts repetidos | Encolar + poll lecturas; backoff en flush. |
| `offline` | Sin red | Solo cola + cache; sin llamadas excepto flush diferido. |

### 4.4 Motor de sync (`OfflineSyncEngine`)

Componente singleton (servicio + hook React) responsable de:

1. Persistir mutaciones.
2. Disparar flush en eventos: NetInfo `online`, AppState `active`, mutación nueva, timer backoff.
3. Exponer métricas a la UI (`pendingCount`, `lastSyncAt`, `failedMutations`).

---

## 5. Taxonomía de operaciones

### 5.1 Encolables offline (MVP — fase A)

| Tipo | API equivalente | Transición / efecto | Prioridad |
|------|-------------------|---------------------|-----------|
| `ORDER_STATUS` | `PATCH /orders/{id}/status` | `ASSIGNED → IN_TRAVEL`, `IN_TRAVEL → DELIVERED` | **Alta** |
| `ORDER_INCIDENT` | `POST /orders/{id}/incidents` | Cancela pedido vía incidencia | **Alta** |

Justificación: cubren la user story del informe y los casos de prueba 4.2 / 4.4.

### 5.2 Encolables offline (fase B — best effort)

| Tipo | API | Notas |
|------|-----|-------|
| `RIDER_LOCATION` | `PATCH /riders/{id}/location` | Buffer circular (últimos N puntos o 1 cada T segundos). Descartar puntos viejos al flush. |
| `SHIFT_CHECK_IN` / `CHECK_OUT` | `POST .../check-in`, `check-out` | Solo si el slot aún es válido al reconectar; riesgo de no-show si tarda mucho. |

### 5.3 Solo online (no encolar)

| Operación | Motivo |
|-----------|--------|
| Assign / aceptar pedido | Producto: auto-assign; rider no dispara assign. |
| `cash-settlement` | Antifraude: requiere confirmación servidor inmediata; riesgo de doble rendición. |
| Join pool, reservar turnos, payout CBU | Onboarding; datos contractuales. |
| Push token register | Degradación silenciosa ya existente. |
| Login / refresh JWT | Supabase maneja refresh; sin sesión no se encola nada sensible. |

---

## 6. Pipeline propuesto (alto nivel)

```
Acción del rider (tap)
        │
        ▼
   ¿Sesión JWT válida en memoria?
        │ no → bloquear con mensaje "Sin sesión"
        ▼ sí
   Validación local (transición permitida en snapshot)
        │
        ▼
   Actualizar snapshot optimista + UI
        │
        ▼
   Persistir OfflineMutation (AsyncStorage)
        │
        ▼
   ¿online? ──no──► Esperar NetInfo / timer
        │                    │
       sí                    │
        ▼                    │
   OfflineSyncEngine.flush() ◄┘
        │
        ▼
   Por cada mutación pending (orden global: createdAt, luego clientSequence por order)
        │
        ▼
   HTTP → backend
        │
   ┌────┴────┐
   OK      Error
   │         │
   ▼         ▼
 acked    clasificar (§9)
   │
   ▼
 Refetch pedidos activos + merge
   │
   ▼
 Notificar listeners (DeliverySyncContext)
```

---

## 7. Almacenamiento local

### 7.1 Claves AsyncStorage (MVP)

| Clave | Contenido |
|-------|-----------|
| `@dp/offline/mutations/v1` | Array JSON de `OfflineMutation` (máx. 200 entradas; FIFO drop de `acked`). |
| `@dp/offline/orders/cache/v1` | Último listado de pedidos activos del rider (para render offline). |
| `@dp/offline/sync/meta/v1` | `{ lastFlushAt, lastFlushError, schemaVersion }`. |

### 7.2 Límites y retención

- Máximo **50 mutaciones pending** por dispositivo; si se supera, bloquear nuevas acciones con mensaje “Sincronizá antes de continuar”.
- Mutaciones `failed` (conflicto irreconciliable) se conservan **7 días** para soporte/administrador.
- Ubicaciones: ring buffer de **30** puntos o **15 minutos**, lo que ocurra primero.

### 7.3 Evolución (opcional)

Si la cola crece (incidencias + fotos + telemetría), migrar mutaciones a **expo-sqlite** con índice `(orderId, clientSequence)` sin cambiar el contrato del motor.

---

## 8. Integración con arquitectura mobile existente

### 8.1 `DeliverySyncContext`

Hoy: realtime + poll de **lectura**.

Propuesta:

```typescript
type DeliverySyncContextValue = {
  realtimeStatus: RealtimeConnectionStatus;
  connectivity: ConnectivityMode;
  offlinePendingCount: number;
  registerListener: ...;
  flushOfflineQueue: () => Promise<FlushResult>;
};
```

- NetInfo alimenta `connectivity`.
- Tras `connected` en Realtime **o** NetInfo `online`, llamar `flushOfflineQueue()`.
- El poll de 30 s sigue refrescando lecturas; si hay mutaciones pending, el refetch usa **merge** (§10).

### 8.2 `pedidosApi` → capa `OrderCommandService`

Nueva fachada usada por `PedidosScreen`:

```typescript
await orderCommands.transitionStatus(orderId, 'IN_TRAVEL', { optimistic: true });
// Encola si offline; ejecuta directo si online y ack inmediato.
```

`api.service.ts` queda como transporte HTTP puro; la política offline vive en `offline-sync/`.

### 8.3 Autenticación

El interceptor axios ya adjunta JWT Supabase. Offline:

- Si el token expiró durante la desconexión, el flush falla con `401` → **pausar cola**, pedir re-login, reanudar tras refresh.
- No persistir el token en la cola de mutaciones.

---

## 9. Reconciliación y manejo de errores

### 9.1 Respuesta exitosa (2xx)

- Marcar mutación `acked`.
- Reemplazar snapshot del pedido con `OrderDTO` devuelto.
- Si era `DELIVERED`, actualizar efectivo local del rider (`AuthContext.refreshCash()`).

### 9.2 Error de red / timeout

- Restaurar mutación a `pending`, incrementar `attempts`.
- Backoff exponencial: 2 s, 5 s, 15 s, 60 s (cap).
- UI: contador “Reintentando…”.

### 9.3 Transición inválida (400 — estado ya avanzó)

Ejemplo: el rider encoló `IN_TRAVEL` offline, pero un admin reassign dejó el pedido en `READY`.

1. `GET /orders/{id}` — estado autoritativo.
2. Si el servidor **ya está en el estado deseado o más adelante** (`DELIVERED` cuando pedíamos `IN_TRAVEL`): marcar mutación `acked` (**idempotencia por estado**).
3. Si el servidor está **atrás** del optimista local pero la transición sigue siendo válida: reintentar PATCH.
4. Si irreconciliable (pedido `CANCELLED`, otro rider): mutación `conflict`, revertir snapshot local, alerta al rider.

### 9.4 Conflicto de negocio (409 / reglas pool)

- `cash_settlement_blocked`, rider distinto, etc.: `failed` + mensaje explícito; no reintentar automáticamente.

### 9.5 Orden entre mutaciones del mismo pedido

Si hay en cola:

1. `ORDER_STATUS` → IN_TRAVEL  
2. `ORDER_STATUS` → DELIVERED  

El flush **serializa** por `orderId`. Si (1) falla permanentemente, **no** ejecutar (2) automáticamente (evitar DELIVERED sin IN_TRAVEL en servidor).

### 9.6 Incidencias vs estados

Si se encola incidencia y luego DELIVERED offline, al flush: la incidencia cancela el pedido → descartar DELIVERED pendiente como obsoleto (`superseded`).

---

## 10. Merge lectura servidor ↔ cache local

Al refetch (`GET /orders?riderId=...`):

```
para cada pedido P:
  snapshot = local[P.id]
  if snapshot._localStatus && pendingMutations(P.id) > 0:
     mostrar max(serverStatus, localStatus) según orden del enum operativo
  else:
     mostrar serverStatus
```

Orden operativo propuesto: `ASSIGNED < IN_TRAVEL < DELIVERED < CANCELLED`.

Tras flush completo de un pedido, `_localStatus` se elimina.

---

## 11. Cambios opcionales en backend (fase C)

El MVP **no requiere** cambios en API si se implementa idempotencia por lectura (§9.3). Mejoras recomendadas:

| Mejora | Beneficio |
|--------|-----------|
| Header `X-Client-Mutation-Id: {uuid}` en PATCH/POST | Tabla `client_mutations` — dedup estricto; respuesta cacheada. |
| Campo opcional `client_timestamp` en PATCH status | Auditoría de cuándo el rider tocó el botón vs cuándo llegó al servidor. |
| Endpoint `POST /api/orders/{id}/status/batch` | Flush de IN_TRAVEL + DELIVERED en un round-trip (menos carrera). |

Reglas actuales en `OrderService` que el diseño **respeta**:

```text
ASSIGNED → IN_TRAVEL → DELIVERED
```

Cobro CASH al pasar a `DELIVERED` ocurre en servidor (`PaymentService.applyCashCollectionOnDelivery`) — por eso DELIVERED offline debe flush antes de mostrar “liquidación disponible” como definitiva.

---

## 12. Flujo de implementación detallado (referencia §12 optimizador)

> **Estado:** ✅ implementado en `mobile/src/offline/` (mayo 2026).

Esta sección describe **exactamente** lo que debería hacer el código al implementarse.

### 12.1 Disparo de flush

El `OfflineSyncEngine` ejecuta `flush()` cuando ocurre **cualquiera** de:

1. NetInfo pasa a `connected`.
2. App vuelve a `active` (foreground).
3. Nueva mutación encolada **y** `connectivity !== offline`.
4. Timer backoff mientras hay `pending` y hay red.
5. Usuario pulsa “Reintentar sincronización” en banner.

Un mutex evita flushes concurrentes.

### 12.2 Selección de mutaciones

1. Cargar cola desde AsyncStorage.
2. Filtrar `state ∈ { pending, in_flight }` (recuperar `in_flight` huérfanas de crash como `pending`).
3. Ordenar por `createdAt` ASC, desempate `clientSequence` ASC.
4. Agrupar por `orderId`; procesar **una mutación a la vez por pedido** en la pasada, rotando entre pedidos (fairness).

### 12.3 Ejecución HTTP

| type | Request |
|------|---------|
| `ORDER_STATUS` | `PATCH /api/orders/{id}/status` `{ status }` |
| `ORDER_INCIDENT` | `POST /api/orders/{id}/incidents` `{ code, notes }` |
| `RIDER_LOCATION` | `PATCH /api/riders/{id}/location` `{ latitude, longitude }` |

Marcar `in_flight` antes del await; persistir.

### 12.4 Post-flush

1. Eliminar mutaciones `acked` > 24 h del array persistido.
2. `GET /orders` activos del rider.
3. Merge §10.
4. Emitir `onOrdersChange` en `DeliverySyncContext`.
5. Actualizar `lastFlushAt` en meta.

### 12.5 Diagrama de flujo

```mermaid
flowchart TD
  A[Tap rider] --> B[Validar transición local]
  B --> C[Snapshot optimista + persist mutation]
  C --> D{¿Red disponible?}
  D -->|Sí| E[flush mutex]
  D -->|No| F[Banner offline]
  F --> G[NetInfo online / App active]
  G --> E
  E --> H[Ordenar cola]
  H --> I[HTTP comando]
  I --> J{Resultado}
  J -->|2xx| K[acked + refetch]
  J -->|400 estado| L[GET reconciliar §9.3]
  J -->|Red| M[backoff pending]
  L --> K
  L --> N[conflict UI]
  K --> O[Emit onOrdersChange]
```

### 12.6 Ubicación GPS offline (fase B)

Pipeline separado **`LocationOutbox`**:

- No bloquea mutaciones de pedido.
- Flush envía **solo el último punto** si hay backlog > 5 (el mapa en web necesita posición reciente, no historial completo).
- Si flush falla, descartar puntos > 1 h antiguos.

---

## 13. Experiencia de usuario

### 13.1 Indicadores

| Elemento | Comportamiento |
|----------|----------------|
| Banner global | “Sin conexión · N cambios pendientes” / “Sincronizando…” / “Error al sincronizar — Reintentar” |
| Tarjeta pedido | Chip “Pendiente de envío” si hay mutación no acked para ese id |
| Botones IN_TRAVEL / ENTREGADO | Habilitados offline si transición local válida |
| Mapa | Sigue con GPS local; ruta puede estar desactualizada — leyenda “Mapa sin conexión” |

### 13.2 Copy al entregar offline

> “Entrega registrada en el teléfono. Se enviará al sistema cuando vuelva internet.”

Evitar “Entregado ✓” definitivo hasta ack; usar “Entregado (pendiente de sync)”.

### 13.3 Conflictos

Pantalla modal breve:

> “Este pedido cambió en el servidor (cancelado / reasignado). Revisá la lista actualizada.”

Botón: “Entendido” → refetch forzado.

---

## 14. Casos de prueba

### 14.1 Automatizados (Jest + mocks)

| Caso | Expectativa |
|------|-------------|
| Encolar IN_TRAVEL offline | Snapshot local IN_TRAVEL; 1 pending. |
| Flush FIFO dos estados | IN_TRAVEL ack antes de DELIVERED. |
| 400 pero servidor ya IN_TRAVEL | Mutación ack sin error usuario. |
| Incidencia + DELIVERED encolados | Tras incidencia ack, DELIVERED descartado. |
| Cola llena | Nueva acción bloqueada. |

### 14.2 Manuales (informe / defensa)

1. Modo avión con pedido ASSIGNED → IN_TRAVEL → DELIVERED → desactivar avión → comercio ve estados en web.
2. IN_TRAVEL offline, admin reassign en web → al reconectar, rider ve conflicto claro.
3. App kill con cola pending → reopen → flush automático.
4. Túnel corto (< 30 s) — acción online directa sin cola.

---

## 15. Fases de entrega sugeridas

| Fase | Alcance | Archivos probables |
|------|---------|-------------------|
| **A** | Cola + ORDER_STATUS + UI banner | `mobile/src/offline/*`, `OrderCommandService`, `PedidosScreen`, `DeliverySyncContext` |
| **B** | Incidencias + merge refinado + tests Jest | `offline-sync.engine.test.ts` |
| **C** | Location outbox + check-in opcional | `location.service.ts` |
| **D** | Backend `X-Client-Mutation-Id` | `OrderController`, migración SQL |

Spec sugerido: [`specs/019-mobile-offline-sync.md`](../specs/019-mobile-offline-sync.md).

---

## 16. Fuera de alcance

- Operar **asignación** o **planning** offline.
- Cola multi-dispositivo (mismo rider en dos teléfonos).
- CRDT / sync bidireccional general de pedidos.
- Modo offline para **web** o **admin**.
- Garantía legal de timestamp del dispositivo (solo operativo; auditoría fina requiere §11 backend).

---

## 17. Relación con otros documentos

| Documento | Relación |
|-----------|----------|
| [`optimizador.md`](./optimizador.md) | El planning corre en servidor; offline mobile no dispara assign. Tras DELIVERED sync, `PoolPlanningTriggerEvent` sigue igual. |
| [`realtime.md`](./realtime.md) | Realtime = lectura; cola offline = escritura diferida. |
| [`excepciones-pedido.md`](./excepciones-pedido.md) | Incidencias encolables; cancelación definitiva en servidor. |
| [`pendientes-3er-ciclo.md`](./pendientes-3er-ciclo.md) | §5.4 — este doc es la propuesta de cierre. |
| [`mobile-pendientes.md`](./mobile-pendientes.md) | Actualizar cuando fase A esté implementada. |

---

## 18. Referencias de código (punto de partida)

| Área | Ubicación actual |
|------|------------------|
| Pantalla rider | `mobile/src/screens/PedidosScreen.tsx` |
| API pedidos | `mobile/src/services/api.service.ts` |
| Sync lectura | `mobile/src/contexts/DeliverySyncContext.tsx` |
| Realtime | `mobile/src/services/supabase-realtime.service.ts` |
| Reglas estado | `api/.../OrderService.java` (`assertTransition`, `setStatus`) |
| Incidencias | `api/.../OrderIncidentService.java` |
| Precedente AsyncStorage | `mobile/src/services/pending-registration.ts`, `geocoding.service.ts` |

---

*Documento de diseño — no implica implementación desplegada. Actualizar §12 cuando el motor exista en el repositorio.*
