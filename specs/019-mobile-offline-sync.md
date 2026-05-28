# Spec 019 — Soporte offline mobile (cola de mutaciones)

**Estado:** ✅ implementado (fases A + B, mayo 2026)  
**Docs:** [`mobile-offline-sync.md`](../documentacion/mobile-offline-sync.md), informe 3er ciclo (user story §4, § Manejo desconexiones)

## Objetivo

Permitir que el repartidor **registre hitos de entrega sin conexión** (iniciar viaje, marcar entregado, reportar incidencia), persista los comandos en disco y **reconcilie** con el backend al volver la red, respetando las transiciones de `OrderService`.

Escrituras siguen **solo por REST API**; Supabase Realtime permanece en lectura.

## Prerrequisitos

- Spec **015** (realtime mobile) recomendado — `DeliverySyncContext` operativo.
- Spec **006** (incidencias) implementado en API.
- Rider autenticado con JWT Supabase (interceptor axios existente).

## Alcance por fases

| Fase | Contenido | Obligatoria para cerrar spec |
|------|-----------|------------------------------|
| **A** | Cola + `ORDER_STATUS` (IN_TRAVEL, DELIVERED) + UI banner | **Sí** |
| **B** | Incidencias encoladas + merge refinado + tests Jest | **Sí** |
| **C** | Location outbox (best effort) | Opcional |
| **D** | Backend `X-Client-Mutation-Id` | Opcional / stretch |

Este spec se considera **✅ implementado** al completar fases **A + B** con criterios de aceptación verificados.

---

## Entregables

### Fase A — Motor de cola y estados de pedido

#### Mobile — módulo `offline/`

- [x] `OfflineMutation` (tipos + validación).
- [x] `OfflineMutationStore` — persistencia AsyncStorage (`@dp/offline/mutations/v1`, `@dp/offline/sync/meta/v1`).
- [x] `OfflineSyncEngine` — flush con mutex, backoff exponencial, clasificación de errores (§9 del doc diseño).
- [x] `OrderCommandService` — fachada usada por pantallas: `transitionStatus(orderId, status)`.
- [x] Snapshot optimista por pedido (`_localStatus`, contador pending).
- [x] Límite: máx. 50 mutaciones `pending`; bloqueo con mensaje claro si se supera.

#### Mobile — integración

- [x] `@react-native-community/netinfo` (o equivalente Expo) → `ConnectivityMode` (`online` | `degraded` | `offline`).
- [x] Extender `DeliverySyncContext`:
  - [x] `connectivity`, `offlinePendingCount`, `flushOfflineQueue()`.
  - [x] Disparar flush en: NetInfo online, AppState `active`, nueva mutación (si hay red).
- [x] `PedidosScreen`: botones IN_TRAVEL / DELIVERED usan `OrderCommandService` (no `pedidosApi` directo).
- [x] Banner global: “Sin conexión · N pendientes” / “Sincronizando…” / “Reintentar”.
- [x] Chip en tarjeta de pedido: “Pendiente de envío” si hay mutaciones no acked.
- [x] Copy entrega offline: “Entregado (pendiente de sync)” hasta ack del servidor.

#### Mobile — cache lectura

- [x] `@dp/offline/orders/cache/v1` — último listado activo del rider para render mínimo offline.
- [x] Merge post-refetch según doc diseño §10.

#### Backend

- [x] **Sin cambios obligatorios** en fase A (idempotencia por `GET` + estado servidor).

#### Docs

- [x] Actualizar [`mobile-pendientes.md`](../documentacion/mobile-pendientes.md) § offline.
- [x] Marcar §12 de [`mobile-offline-sync.md`](../documentacion/mobile-offline-sync.md) cuando el código exista.

---

### Fase B — Incidencias, conflictos y tests

#### Mobile

- [x] Encolar `ORDER_INCIDENT` → `POST /orders/{id}/incidents`.
- [x] Regla: si incidencia acked, descartar `DELIVERED` pendiente del mismo pedido como obsoleto.
- [x] Modal de conflicto cuando servidor tiene estado irreconciliable (cancelado, otro rider, etc.).
- [x] Botón manual “Reintentar sincronización” en banner.
- [x] Recuperar mutaciones `in_flight` huérfanas como `pending` al iniciar app.

#### Tests (Jest)

- [x] `offline-mutation-store.test.ts` — persistencia round-trip.
- [x] `offline-sync-engine.test.ts`:
  - [x] Encolar IN_TRAVEL offline → 1 pending.
  - [x] Flush FIFO: IN_TRAVEL antes de DELIVERED mismo pedido.
  - [x] 400 pero servidor ya en estado deseado → ack sin error usuario.
  - [x] Incidencia + DELIVERED encolados → DELIVERED descartado tras incidencia.
  - [x] Cola llena → nueva acción rechazada.

Configurar script en `mobile/package.json` si no existe: `"test": "jest"`.

---

### Fase C — Location outbox (opcional)

- [ ] `LocationOutbox` separado del motor de pedidos.
- [ ] Ring buffer (máx. 30 puntos o 15 min).
- [ ] Flush envía último punto si backlog > 5.
- [ ] Integrar con `location.service` / `PedidosScreen` sin bloquear mutaciones de pedido.

---

### Fase D — Backend idempotencia (opcional)

- [ ] Header `X-Client-Mutation-Id` en PATCH status / POST incidents.
- [ ] Tabla `client_mutations` + dedup en `OrderController`.
- [ ] Test integración: mismo UUID dos veces → 200 idempotente.

---

## Criterios de aceptación

### Funcionales (manual — obligatorios)

| # | Escenario | Resultado esperado |
|---|-----------|-------------------|
| M1 | Pedido `ASSIGNED`, modo avión, tap “Iniciar entrega” | UI muestra IN_TRAVEL; 1 mutación pending; banner offline. |
| M2 | Tras M1, modo avión, tap “Entregado” | UI muestra entrega pendiente de sync; 2 mutaciones pending. |
| M3 | Desactivar modo avión | Flush automático; web/comercio ve IN_TRAVEL y luego DELIVERED; banner limpio. |
| M4 | Kill app con cola pending → reopen con red | Flush automático al abrir; estados consistentes con servidor. |
| M5 | IN_TRAVEL offline; admin reassign/cancel en web; reconectar | Rider ve modal de conflicto; lista refetch; no crash. |
| M6 | Reportar incidencia offline → reconectar | Pedido cancelado en servidor; sin DELIVERED huérfano en cola. |
| M7 | Túnel corto (< 5 s) sin modo avión | Acción online directa (sin cola) o flush inmediato; UX fluida. |

### Técnicos (automáticos — obligatorios tras fase B)

| # | Check |
|---|--------|
| T1 | `cd mobile && npx tsc --noEmit` verde. |
| T2 | `cd mobile && npm test` — tests offline en verde. |
| T3 | `cd api && mvn test` verde (sin regresiones). |
| T4 | Escrituras **no** van a Supabase directo desde mobile. |
| T5 | Rider en pool **no** puede encolar assign / aceptar pedido. |

### Checklist de regresión

- [ ] Realtime + poll de `DeliverySyncContext` siguen refrescando lecturas.
- [ ] Push de asignación (spec 016) no rompe al abrir pedido tras sync.
- [ ] Cobro CASH al DELIVERED ocurre en servidor tras ack (efectivo no adelantado en UI como definitivo).
- [ ] Liquidación de efectivo (`ModalLiquidarEfectivo`) **no** usa cola offline (solo online).

---

## Verificación

```bash
# Automático
cd mobile && npx tsc --noEmit
cd mobile && npm test -- --testPathPattern=offline
cd api && mvn -q test

# Manual (M1–M7)
# 1. Rider con pedido ASSIGNED en pool demo
# 2. Modo avión / Network Link Conditioner
# 3. PedidosScreen → IN_TRAVEL → DELIVERED → restaurar red
# 4. Web dashboard: verificar estados y timestamps
```

---

## Fuera de alcance

- Assign / aceptar pedido offline.
- Cola offline para `cash-settlement`, join pool, reservas de turno, CBU.
- Sync offline en web o panel admin.
- CRDT / mismo rider en dos dispositivos.
- Garantía legal de timestamp del dispositivo (auditoría fina → fase D backend).

---

## Commit sugerido

```text
feat(spec-019): cola offline mobile para estados e incidencias de pedido
```

Sub-commits opcionales:

```text
feat(spec-019): fase A — OfflineSyncEngine y ORDER_STATUS
feat(spec-019): fase B — incidencias encoladas y tests Jest
feat(spec-019): fase C — location outbox
```

---

## Referencias

| Recurso | Ruta |
|---------|------|
| Diseño completo | [`documentacion/mobile-offline-sync.md`](../documentacion/mobile-offline-sync.md) |
| Pendientes informe | [`documentacion/pendientes-3er-ciclo.md`](../documentacion/pendientes-3er-ciclo.md) §5.4 |
| Reglas de estado API | `api/.../OrderService.java` |
| Pantalla rider | `mobile/src/screens/PedidosScreen.tsx` |
