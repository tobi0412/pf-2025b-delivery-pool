# Checklist web — cerrar flujos funcionales (informe PDF)

Referencia: `Grupo04-2doCiclo (1).pdf` (REQ 1–7, casos §30–31).  
Alcance global API/mobile: [`informe-alcance.md`](./informe-alcance.md) · specs: [`specs/checklist.md`](../specs/checklist.md).

**Última revisión:** mayo 2026.

**Leyenda:** ☐ pendiente · 🟡 parcial · ✅ hecho · — no aplica en web

---

## Resumen

| Prioridad | Bloque | Ítems | Estado |
|-----------|--------|-------|--------|
| **P1** | Operativa diaria del comercio | 4 | 🟡 (geocode: mayormente ✅ en backend/web mapa) |
| **P2** | Admin pool (efectivo UI + excepciones) | 4 | 🟡 — ver § Modelo de efectivo |
| **P2-bis** | Efectivo: API, rendición bilateral, compensación | 4 | ☐ |
| **P3** | Comercio / perfil | 2 | 🟡 |
| **P4** | Pulido informe / UX | 3 | ☐ |
| — | Fuera de alcance web | 4 | — |

---

## Modelo de efectivo y rendición (REQ 5–6)

Documento de **intención de producto** para el pool cooperativo. Las tareas de implementación están en **P2** y **P2-bis** más abajo.

### Objetivo antifraude

El repartidor cobra efectivo del cliente final en la calle. Eso genera tentación de quedarse con el dinero. El sistema limita cuánto efectivo puede acumular **sin rendir**, de modo que:

- No pueda seguir recibiendo pedidos en efectivo hasta **dejar el dinero en un comercio** de su ruta (idealmente el **próximo local** donde pasa).
- Tras rendir, baja su saldo en mano y **vuelve a tener cupo** para nuevos pedidos en efectivo (incluido uno del local donde acaba de dejar plata).

El tope no es una multa: es un **cinturón de seguridad** operativo.

### Tres flujos de dinero (no mezclar)

| Flujo | Quién ↔ quién | Qué registra el sistema |
|-------|----------------|-------------------------|
| **Cobro del pedido** | Cliente → repartidor (en la entrega) | `CASH_COLLECTED` + sube `rider.current_cash_amount` |
| **Rendición** | Repartidor → comercio (en el local) | `CASH_SETTLED` + baja `current_cash_amount` |
| **Honorarios** | Pool → repartidor (liquidación semanal) | Snapshot al `close`; transferencia **fuera** del sistema |

El monto del pedido (`Order.amount`) **no es** el honorario del repartidor.

### Tope de efectivo: reglas de negocio

| Regla | Descripción |
|-------|-------------|
| **Un tope por pool** | `pool.cash_limit_default` define el límite cooperativo (ej. $500.000). |
| **Mismo tope por repartidor** | Cada rider del pool usa ese límite: `rider.cash_limit` = tope del pool. |
| **Propagación** | Si el admin cambia el tope en la config del pool, **todos los riders del pool** deben actualizar su `cash_limit`. |
| **Solo afecta CASH** | Pedidos con `payment_method = TRANSFER` no suman al tope ni lo bloquean. |
| **Control al asignar** | No se asigna un pedido en efectivo si `current_cash + monto_pedido > cash_limit`. |
| **Tras rendir** | Al confirmarse la rendición, baja `current_cash_amount`; el repartidor recupera cupo para nuevos pedidos en efectivo. |

**Visión de ruta (informe):** la rendición debería ocurrir en el **próximo comercio de la ruta**, no en cualquier local arbitrario. Hoy el mobile permite elegir comercio entre los que tiene en contexto; forzar “próxima parada” es mejora futura del optimizador/refill.

### Rendición: acuerdo entre dos partes (no unilateral)

Para evitar actores maliciosos, **registrar rendición no puede ser un click unilateral**:

| Actor | Riesgo si no hay contraparte | Regla deseada |
|-------|------------------------------|---------------|
| **Repartidor** | Dice “rendí” sin entregar plata | El **comercio confirma** recepción (o rechaza con motivo). |
| **Comercio** | Dice “no me rindió” cuando sí lo hizo | El sistema debe quedar con **evidencia** (monto, local, timestamp, estados); disputas no borran cobros ya registrados sin flujo explícito. |

Estados sugeridos para una rendición: `PENDING_CONFIRMATION` → `CONFIRMED` / `REJECTED`. Solo `CONFIRMED` descuenta efectivo del rider y cuenta como rendido en liquidación.

**Estado actual del código:** `POST /api/payments/cash-settlement` confirma al instante (`PaymentStatus.CONFIRMED`) desde la app del repartidor, **sin confirmación del comercio**. Ver P2-bis.

### Desbalances entre comercios y compensación

En la práctica el repartidor junta efectivo de **varios locales** y puede **rendir en uno solo** (el de su ruta). Eso genera desbalance contable:

- Comercio **A**: el rider cobró $10.000 de pedidos de A.
- Comercio **B**: el rider rinde $10.000 en B (parada siguiente).

El dinero físico quedó en B, pero **económicamente pertenecía en parte a A**. El pool debe **compensar saldos entre comercios** para que cada uno quede cuadrado al cierre del período.

```
Ejemplo simplificado (mismo período):

  Comercio A: cobrado $10.000, rendido en A $0   → saldo neto +$10.000 (le deben)
  Comercio B: cobrado $0,     rendido en B $10.000 recibido del rider
                                              → según trazabilidad, parte es de A

  Compensación: A transfiere a B (fuera del sistema) o el informe de liquidación
  muestra “A debe $X a B” para que el admin pool coordine.
```

En liquidación (`LiquidationSummary`: `cash_collected` vs `cash_settled` por período) ya hay base para el cierre; falta **desglose por comercio origen del cobro vs comercio donde se rindió** en UI web (P2-bis).

### Diagrama de flujo (visión)

```mermaid
sequenceDiagram
  participant C as Cliente
  participant R as Repartidor
  participant L as Local (comercio)
  participant S as Sistema

  C->>R: Paga efectivo en entrega
  R->>S: DELIVERED → CASH_COLLECTED
  Note over R,S: current_cash sube; si supera tope, no más assign CASH

  R->>L: Entrega efectivo en próximo local
  R->>S: Solicita rendición
  L->>S: Confirma (o rechaza) recepción
  S->>S: CASH_SETTLED, baja current_cash
  Note over R,S: Cupo de tope liberado; puede tomar pedido del local

  S->>S: Cierre liquidación semanal
  Note over S: Compensa desbalances entre comercios + honorarios riders
```

### Qué está implementado hoy vs visión

| Ítem | Visión | Código actual |
|------|--------|---------------|
| Tope al asignar pedido CASH | ✅ | `OrderService.assignRider` compara `current + amount` vs `cash_limit` |
| Tope ignorado en TRANSFER | ✅ | Tests `PaymentServiceIntegrationTest` |
| `cash_settlement_blocked` bloquea assign | ✅ | Flag en rider; tests |
| Tope configurable por pool | 🟡 | `pool.cash_limit_default` en API; **sin UI web** |
| Tope rider = tope pool | 🟡 | Campos separados; **no se sincroniza** al cambiar pool ni al join |
| Rendición bilateral comercio↔rider | ❌ | Solo repartidor en mobile; confirmación inmediata |
| Rendición atada a “próximo local” | ❌ | Rider elige comercio en modal |
| Compensación entre comercios en UI | 🟡 | Totales en liquidación; **sin matriz origen/destino** |
| Faltante descontado de honorario | ✅ | `honorario.md` §6, liquidación |

Referencias: [`dinero-liquidacion.md`](./dinero-liquidacion.md), [`honorario.md`](./honorario.md) §6–7, `PaymentService`, `ModalLiquidarEfectivo` (mobile).

---

## P1 — Operativa diaria del comercio

### 1.1 Estados operativos explícitos en pedidos activos

| | |
|---|---|
| **REQ** | 2 (seguimiento), 3.3 (sin rider disponible) |
| **Problema** | Pedidos `READY` sin asignar no explican la causa (sin repartidor, fuera de turno, geocode, etc.). |
| **Dónde** | `web/lib/active-order.ts`, `web/components/ActiveOrdersList.tsx`, `web/app/page.tsx` |
| **Criterio de aceptación** | Cada pedido activo muestra badge o mensaje contextual cuando está listo pero sin rider; cancelaciones por incidencia muestran motivo en historial. |

- [ ] Extender `ActiveOrder` con campos útiles (`geocode_failed`, rider nullable + hint).
- [ ] Banner en tarjeta `READY` sin rider: «Esperando repartidor disponible».
- [ ] En historial, pedidos `CANCELLED` vinculados a incidencia muestran código/notas (si API lo expone en `GET /api/orders/page`).

### 1.2 Geocodificación sin coords — **mayormente automático** (UX opcional)

| | |
|---|---|
| **REQ** | 2, spec 005 |
| **Estado real** | 🟡 El retry manual en UI **no es crítico**; el sistema ya geocodifica en cascada. |

**Cuándo se geocodifica hoy (sin botón explícito):**

| Momento | Dónde | Qué hace |
|---------|--------|----------|
| Crear pedido | `OrderService.geocodeDestinationIfNeeded` | Geocode sync en el POST si faltan coords |
| Crear pedido (web) | `CreateOrderForm` + Geoapify | Envía coords si el usuario elige dirección en el autocomplete |
| Abrir mapa | `MapView` → `resolveMapPositionWithOptionalGeocode` | Geocode en cliente y `PATCH` coords al backend si faltaban |
| Planning / assign | `PlanningCoordinatesHydrationService` | Reintenta geocode antes del batch |
| Job cada ~60 s | `PoolPlanningBackupScheduler` | `retryPendingGeocodeCandidates()` + planning |

El mensaje en `CreateOrderForm` («El sistema reintentará…») describe el comportamiento real.

**Cuándo sí hace falta UI:**

- Dirección **ambigua o inválida** → `geocode_failed=true` y no se puede «Marcar listo» (`mark-ready` exige coords).
- Destino **fuera de la geocerca** del pool.
- Geoapify **no configurado** en backend.

| | |
|---|---|
| **API manual (respaldo)** | `POST /api/orders/{id}/retry-geocode`, `PATCH …/destination-coordinates` |
| **Prioridad** | **P4 / nice-to-have** — no bloquea el flujo si la dirección es corregible |
| **Criterio mínimo** | Mostrar badge «Ubicación pendiente» cuando `geocode_failed` y explicar por qué falla «Marcar listo» |

- [ ] Mapear `geocode_failed` en tipos web (transparencia, no retry obligatorio).
- [ ] ~~UI de retry manual~~ — opcional; el job + mapa ya cubren reintentos.
- [ ] **Sí útil:** permitir corregir dirección/coords en pedido `PENDING` con geocode fallido (único caso donde el auto-retry no alcanza).

### 1.3 Feedback de cancelación por incidencia (comercio)

| | |
|---|---|
| **REQ** | 2, 6 (spec 006) |
| **Problema** | Incidencias solo visibles en admin pool; el comercio no entiende por qué se canceló un pedido. |
| **Dónde** | Panel `/`, `web/app/orders/history/page.tsx` |
| **Criterio de aceptación** | Comercio ve en detalle del pedido cancelado: código de incidencia, fecha y notas (solo lectura). |

- [ ] Consumir incidencia por `order_id` o campo embebido en order DTO (coordinar con API si falta).
- [ ] Mostrar bloque «Cancelado por incidencia» en historial y/o toast realtime al cambiar estado.

### 1.4 Realtime coherente con excepciones

| | |
|---|---|
| **REQ** | 2 |
| **Dónde** | `web/hooks/use-delivery-realtime.ts` |
| **Criterio de aceptación** | Cambio a `CANCELLED` por incidencia refresca lista activa sin recargar página. |

- [ ] Verificar que `refetchActiveOrders` cubre cancelaciones; ajustar suscripción si hace falta.

---

## P2 — Admin pool (efectivo + excepciones operativas)

### 2.1 Tope de efectivo del pool (`cash_limit_default`)

| | |
|---|---|
| **REQ** | 1 (reglas operativas), 5.2 — ver § Modelo de efectivo |
| **API** | `POST /api/pools`, `PATCH /api/pools/{id}` — campo `cash_limit_default` |
| **Problema** | Existe en modelo/API; la web no lo configura al crear ni editar pool. |
| **Dónde** | `web/app/pools/page.tsx` (crear), `PoolAdminWorkspace` / sección General |
| **Criterio de aceptación** | Admin define tope del pool; al guardar, **todos los riders del pool** reciben el mismo `cash_limit` (API — ver 2.5). |

- [ ] Campo numérico en diálogo «Crear pool».
- [ ] Sección de edición en admin (junto a radio operativo).
- [ ] Mostrar tope vigente en `PoolConfigSummarySection` o roster.
- [ ] Texto de ayuda: «Tope máximo de efectivo en mano por repartidor antes de rendir».

### 2.2 Saldos de efectivo por repartidor

| | |
|---|---|
| **REQ** | 5.2, 5.3, 6.2 — ver § Modelo de efectivo |
| **API** | `GET /api/riders/{id}/cash-balance` |
| **Problema** | Liquidación muestra totales agregados; no hay vista operativa por rider. |
| **Dónde** | Nueva sección en `PoolAdminWorkspace` (tab General o Registro) |
| **Criterio de aceptación** | Admin ve por rider: efectivo en mano, tope (debe coincidir con pool), % del tope, `cash_settlement_blocked`. |

- [ ] Listar riders del roster con saldo (batch o lazy por rider).
- [ ] Barra de progreso tipo mobile cuando `current / limit > 80%`.
- [ ] Indicador si está bloqueado por rendición pendiente o fraude.

### 2.3 Reasignación manual de pedidos abandonados

| | |
|---|---|
| **REQ** | 3, spec 007 |
| **API** | `POST /api/orders/{id}/reassign` |
| **Problema** | Job automático existe; admin no puede forzar desde UI. |
| **Dónde** | Tab «Registro» en `PoolAdminWorkspace` o lista operativa admin |
| **Criterio de aceptación** | Admin ve pedidos `ASSIGNED` estancados y puede «Liberar / reasignar»; pedido vuelve a `PENDING`/`READY` según reglas API. |

- [ ] Listado filtrado (ASSIGNED + antigüedad) o enlace desde incidencias.
- [ ] Acción con confirmación y manejo de errores 403/409.

### 2.4 Forzar corrida de planning

| | |
|---|---|
| **REQ** | 3 |
| **API** | `POST /api/pools/{id}/planning/run` |
| **Problema** | Sin botón de reintento cuando hay pedidos `READY` sin asignar. |
| **Dónde** | `PoolAdminWorkspace` — tab General o Registro |
| **Criterio de aceptación** | Admin puede disparar planning manual; feedback éxito/error en UI. |

- [ ] Botón «Reintentar asignación» con estado loading.
- [ ] Mensaje si no hay riders elegibles (alineado REQ 3.3).

---

## P2-bis — Efectivo: API + mobile + web comercio (REQ 5–6)

Tareas que cierran la **visión** del § Modelo de efectivo. Parte es backend/mobile; la web entra en confirmación de rendición y compensaciones.

### 2.5 Propagación tope pool → riders (API)

| | |
|---|---|
| **Regla** | `rider.cash_limit` = `pool.cash_limit_default` al join y al cambiar config del pool. |
| **Dónde** | `PoolService.updatePool`, `RiderService.joinPool`, alta de rider al pool |
| **Criterio de aceptación** | PATCH pool con nuevo tope actualiza todos los riders activos del pool; rider nuevo hereda tope al unirse. |

- [ ] Al `updatePool` con `cash_limit_default`, bulk update `riders.cash_limit` del pool.
- [ ] Al `joinPool` rider, setear `cash_limit` desde pool.
- [ ] Test de integración: cambio de tope se refleja en `GET /api/riders/{id}/cash-balance`.

### 2.6 Rendición bilateral (API + mobile + web)

| | |
|---|---|
| **Regla** | Repartidor **inicia**; comercio **confirma o rechaza**; solo entonces baja `current_cash`. |
| **Dónde** | `PaymentService`, `PaymentController`, mobile `ModalLiquidarEfectivo`, **web** bandeja comercio |
| **Criterio de aceptación** | Rendición pendiente visible en web del comercio; confirmar libera cupo al rider; rechazar deja evidencia y no baja saldo. |

- [ ] API: estado `PENDING` / `CONFIRMED` / `REJECTED` en pagos `CASH_SETTLED` (o entidad `CashSettlement`).
- [ ] Mobile: tras “Liquidar”, queda pendiente hasta confirmación (no bajar saldo al instante).
- [ ] **Web comercio:** notificación / lista «Rendiciones pendientes» con monto, rider, confirmar/rechazar.
- [ ] Protección: comercio no puede negar un `CASH_COLLECTED` ya registrado sin flujo de disputa admin.

### 2.7 Compensación entre comercios (liquidación / web)

| | |
|---|---|
| **Regla** | Informe de quién cobró vs dónde se rindió; saldos netos entre locales del pool. |
| **Dónde** | `LiquidationService`, `PoolLiquidationsSection`, posible endpoint `GET …/cash-netting` |
| **Criterio de aceptación** | Admin y comercio ven, por período cerrado, neto de efectivo y “debe / le deben” entre comercios. |

- [ ] API: agregar por comercio `cash_collected_own` vs `cash_settled_received` (trazando `Payment.business` en cobros y rendiciones).
- [ ] Web: tabla de compensación en tab Liquidaciones (admin ve matriz; comercio ve su fila + contrapartes).
- [ ] Nota en UI: transferencias entre comercios son **fuera del sistema** (como honorarios).

### 2.8 Rendición en próximo local (futuro / optimizador)

| | |
|---|---|
| **Regla** | Sugerir o exigir que la rendición sea en la **siguiente parada** de la ruta activa. |
| **Estado** | ❌ no implementado — rider elige comercio en modal |
| **Criterio de aceptación** | Mobile preselecciona próximo local del batch; opcional bloqueo si elige otro. |

- [ ] Definir con planning/refill si es sugerencia blanda o regla dura.
- [ ] Documentar en `optimizador.md` cuando se implemente.

---

## P3 — Comercio / perfil

### 3.1 Editar datos del local

| | |
|---|---|
| **REQ** | 1, diseño Frontend Web (BusinessModule) |
| **API** | `PUT /api/businesses/{id}`, `PATCH /api/businesses/{id}/coordinates` |
| **Problema** | `/profile` es solo lectura; no hay edición de dirección, teléfono, coords. |
| **Dónde** | `web/app/profile/page.tsx`, reutilizar `CreateBusinessForm` o formulario reducido |
| **Criterio de aceptación** | Comercio edita y guarda datos; mapa y nuevos pedidos usan coords actualizadas. |

- [ ] Formulario edit en perfil (por comercio si hay varios).
- [ ] Geocoder + persist coords al guardar.

### 3.2 CBU accesible desde perfil / pool miembro

| | |
|---|---|
| **REQ** | 1, 7 |
| **API** | `PATCH /api/businesses/me/payout-details`, `GET /api/pools/{id}/payout-info` |
| **Estado** | 🟡 — existe en `PoolPayoutSection` pero solo dentro de `/pools` |
| **Criterio de aceptación** | Comercio en pool encuentra CBU desde perfil o enlace directo sin buscar en tabs. |

- [ ] Enlace «Datos de cobro» en `/profile` → pool correspondiente o embed de `PoolPayoutSection`.

---

## P4 — Pulido informe / UX

### 4.1 Interacción mapa ↔ pedido (caso 2.3)

| | |
|---|---|
| **REQ** | 2.3 |
| **Dónde** | `OperationsDashboard.tsx`, `MapView.tsx`, `ActiveOrdersList.tsx` |
| **Criterio de aceptación** | Click en pedido de la lista centra mapa y resalta pin; opcional click inverso. |

- [ ] Estado `selectedOrderId` compartido entre lista y mapa.
- [ ] Highlight visual del pin seleccionado.

### 4.2 Historial de costos dedicado (REQ 7.3)

| | |
|---|---|
| **REQ** | 7.3 |
| **Estado** | 🟡 — selector de períodos en `PoolLiquidationsSection` |
| **Criterio de aceptación** | Vista «Historial de costos» navegable por períodos cerrados; comercio ve solo su fila. |

- [ ] Ruta o tab explícito «Historial» (no mezclado con preview del período abierto).
- [ ] Empty state claro si no hay períodos cerrados.

### 4.3 Export PDF/CSV de liquidación (opcional informe)

| | |
|---|---|
| **REQ** | 7.3 (opcional en informe) |
| **Estado** | ❌ fuera de alcance documentado |
| **Criterio de aceptación** | Botón export en liquidación cerrada genera CSV con costos por comercio + honorarios riders. |

- [ ] Solo si se prioriza defensa académica al 100 %; CSV suele alcanzar.

### 4.4 Limpiar rutas legacy de desarrollo

| | |
|---|---|
| **Dónde** | `web/app/riders/`, `web/app/map/page.tsx` |
| **Criterio de aceptación** | Rutas protegidas con auth, ocultas del nav, o eliminadas si no son parte del producto. |

- [ ] Decidir: borrar, mover a `/dev/*`, o integrar en admin pool.

---

## Ya implementado en web (no rehacer)

| Flujo | Ubicación |
|-------|-----------|
| Auth comercio (login, registro, verify, callback) | `web/app/login`, `register`, `verify-email`, `auth/callback` |
| Crear pedido + método de pago + marcar listo + cancelar | `/`, `CreateOrderSheet`, `CreateOrderForm` |
| Mapa en vivo + realtime Supabase | `OperationsDashboard`, `MapView`, `use-delivery-realtime` |
| Historial paginado | `/orders/history` |
| Crear pool, invitar, join con términos, baja miembros | `/pools`, `/pools/join` |
| Admin: radio, honorarios α, turnos, CBU, liquidaciones, incidencias, compliance | `/pools/[poolId]/admin`, `PoolAdminWorkspace` |
| Onboarding sin comercio | `/` embebe `CreateBusinessForm` |
| Liquidación + costos + honorarios (REQ 7.2) | `PoolLiquidationsSection`, E2E `liquidacion-distribucion.spec.ts` |

---

## Fuera de alcance web (mobile u otro)

| Ítem | Motivo |
|------|--------|
| Aceptar / rechazar pedido (REQ 4.1–4.2) | Auto-assign cooperativo; mobile |
| Check-in, turnos rider, cobro y rendición en calle | Mobile |
| Push / notificaciones operativas | Mobile (spec 016) |
| Pasarela de pagos | Fuera de MVP |

---

## Orden de implementación sugerido

```
P1.1 estados READY sin rider (+ badge geocode_failed si aplica)
  → P1.3 feedback incidencia comercio
  → P2.1 tope efectivo pool (UI)
  → P2.5 propagación tope → riders (API)
  → P2.2 saldos rider (admin web)
  → P2.6 rendición bilateral (API + web comercio + mobile)
  → P2.7 compensación entre comercios (liquidación web)
  → P2.3 reassign + P2.4 planning manual
  → P3.1 editar comercio
  → P3.2 CBU desde perfil
  → P4.* pulido
```

---

## Verificación

```bash
cd web && npm run build
cd web && npm run test:e2e   # liquidación REQ 7.2
```

**Manual mínimo por bloque:**

1. Crear pedido con dirección ambigua → ver retry → marcar listo → asignación.
2. Simular READY sin riders → ver mensaje REQ 3.3.
3. Admin: configurar tope efectivo → verificar que riders heredan límite; rider al tope no recibe pedido CASH; tras rendición confirmada recupera cupo.
4. Comercio: confirmar rendición pendiente del rider; ver neto de efectivo en liquidación.
5. Editar comercio en perfil; verificar mapa.
6. Cerrar período (o fixture E2E) → historial de costos y compensación entre locales.

---

*Generado a partir del cruce PDF + repo (mayo 2026). Actualizar checkboxes al completar cada ítem.*
