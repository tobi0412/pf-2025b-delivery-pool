# Pendientes vs informe — 3er ciclo de entregables

Referencia: [`3er ciclo de entregables.md`](./3er%20ciclo%20de%20entregables.md) (informe académico, fecha 22/05/2026).  
Contraste con el código en `api/`, `web/`, `mobile/` — revisión **mayo 2026** (actualizada tras nueva versión del informe).

Documentos relacionados:

- [`correcciones-informe-3er-ciclo.md`](./correcciones-informe-3er-ciclo.md) — correcciones recomendadas al informe (revisión editorial y defensa).
- [`informe-alcance.md`](./informe-alcance.md) — qué está cubierto a nivel REQ (visión de defensa).
- [`specs/checklist.md`](../specs/checklist.md) — specs 001–019 (implementación técnica por commit).
- [`loquefalta.md`](../loquefalta.md) — pendientes en lenguaje operativo (algunos ítems ya superados).

---

## Leyenda de estados

| Símbolo | Significado |
|---------|-------------|
| ✅ | Implementado y alineado con el informe (backend + UI mínima o flujo E2E demostrable). |
| 🟡 | **Parcial**: lógica en backend, UI incompleta, o comportamiento distinto al del informe. |
| ❌ | **No implementado** (gap real frente al informe). |
| ⛔ | **Fuera de alcance decidido** — documentar en la defensa; no es bug. |
| 🔬 | **Solo validación manual** — código existe; falta probar en dispositivo/entorno real. |

---

## Resumen ejecutivo

El **circuito principal** del informe está resuelto: pools, pedidos, auto-asignación con optimizador, turnos/check-in, honorarios, liquidaciones semanales, incidencias, CBU, geocoding, auth Supabase, push/email en backend, infra Terraform, **y cola offline mobile (spec 019)**.

La **nueva versión del informe** alinea REQ 4 con auto-asignación (sin aceptar/rechazar), documenta offline como implementado y corrige el caso 6.1 a liquidación semanal. Persisten gaps entre la **visión antifraude** (Fig. 4) y la **implementación v1**.

Los **pendientes más importantes** se concentran en:

1. **Antifraude de efectivo como producto** (no solo reglas en backend): configuración visible del tope, saldos por repartidor, rendición bilateral, compensación entre comercios.
2. **UX operativa** para casos problemáticos (sin repartidor, geocode fallido, incidencias para el comercio).
3. **Reportes y exportación** (caso 7.3 CSV, tiempos promedio).
4. **Validación manual** de notificaciones push, deep link de invitación rider y sync offline en dispositivo real.

---

## Matriz por requerimiento funcional

| REQ | Título | Estado global | Principal gap |
|-----|--------|---------------|---------------|
| 1 | Gestión de pools y acceso | 🟡 | Tope de efectivo sin UI; invitaciones sin email desde web |
| 2 | Carga y seguimiento de pedidos | 🟡 | Sin editar pedido; sin reportes operativos |
| 3 | Asignación y ruteo | 🟡 | Sin feedback “en espera”; sin notif. admin; reassign manual sin UI |
| 4 | App repartidor | 🟡 | Offline ✅; push 🔬; estados en casos de prueba mal nombrados |
| 5 | Pagos efectivo / transferencia | 🟡 | Bilateral ✅; sugerencia + bloqueo CASH ✅; modo estricto ❌ |
| 6 | Liquidaciones | 🟡 | Balance inter-comercio ✅; **compensación diaria con comprobantes** ✅ (spec 022); export CSV matriz ❌ |
| 7 | Costos del servicio | 🟡 | Motor ✅; export CSV ❌ |

---

## 1. Antifraude y efectivo

### 1.1 Configurar tope de efectivo del pool (REQ 1, caso 1.1, user story §1)

**Informe:** al crear/configurar un pool, el admin define el tope de efectivo por repartidor (ej. $12.000).

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | Campo `Pool.cash_limit_default` (default $500.000). `POST/PUT /api/pools` acepta `cash_limit_default`. Test: `PoolCrudIntegrationTest.createPool_withRadiusAndCashLimitDefault`. |
| **Asignación** | ✅ | `PlanningPairEligibilityChecker`, `OrderService.assignRider` y `PaymentServiceIntegrationTest` excluyen riders que superarían el tope en pedidos CASH. |
| **Web — crear pool** | ✅ | `web/app/pools/page.tsx` envía `cash_limit_default`. |
| **Web — editar pool** | ✅ | `PoolCashLimitConfigSection` en admin del pool. |
| **Propagación a riders** | ✅ | `PoolService.updatePool` sincroniza vía `RiderJpaDao.syncCashLimitForPool`; `RiderService.joinPool` y `addRiderToPool` copian default. Tests: `PoolCashLimitSyncIntegrationTest`, `RiderJoinPoolIntegrationTest`. |

---

### 1.2 Vista de efectivo por repartidor (admin)

**Informe:** el administrador ve por cada moto: efectivo actual, límite, % usado, bloqueado, elegibilidad.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `GET /api/riders/{id}/cash-balance` → `current_cash_amount`, `cash_limit`, `cash_settlement_blocked`. Listado de riders en roster del pool incluye datos vía `GET /api/pools/{id}/roster`. |
| **Web admin** | ✅ | `PoolWorkspace` roster admin: `$actual / $límite`, badge bloqueado, toggle bloqueo vía `PATCH .../cash-settlement-blocked`. |

---

### 1.3 Rendición de efectivo con confirmación del comercio (REQ 5, Fig. 4)

**Diseño / spec:** [`antifraude-efectivo-bilateral.md`](./antifraude-efectivo-bilateral.md) · [`specs/020-antifraude-rendicion-bilateral.md`](../specs/020-antifraude-rendicion-bilateral.md) — **✅ implementado (spec 020)**

**Informe:** el repartidor inicia rendición → queda pendiente → el comercio confirma o rechaza → recién entonces baja el saldo y se libera cupo.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `POST /cash-settlement` → `PENDING`; confirm/reject endpoints; `CashSettlementBilateralIntegrationTest` |
| **Mobile** | ✅ | Modal pendiente, banner, listado "Mis rendiciones" |
| **Web comercio** | ✅ | Tab Rendiciones + confirmar/rechazar |
| **Web admin** | 🟡 | Vista solo lectura en Registro |
| **Notificaciones** | 🟡 | Push rider confirm/reject; email comercio al crear PENDING |

---

### 1.4 Indicar dónde rendir (próximo local de la ruta)

**Diseño / spec:** [`antifraude-efectivo-bilateral.md`](./antifraude-efectivo-bilateral.md) §5 · [`specs/021-rendicion-proximo-local-y-saldos.md`](../specs/021-rendicion-proximo-local-y-saldos.md)

**Informe (Fig. 4, REQ 5):** al superar tope, la app indica en qué comercio rendir antes de seguir.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `GET /api/riders/me/settlement-suggestion` — `SettlementSuggestionService` (NEXT_PICKUP → HIGHEST_ORIGIN_DEBT → ADMIN_FALLBACK). `settlement_required` en `RiderCashBalanceDTO` / `RiderDTO`. |
| **Mobile** | ✅ | `ModalLiquidarEfectivo` muestra solo el comercio indicado (B3); banner con copy; `suggested_business_id` en POST. Banner por tope en `PedidosScreen`. |
| **Assign** | ✅ | Spec [023](../specs/023-rendicion-gracia-en-proximo-local.md): gracia en comercio sugerido (`SettlementGraceService`, `PlanningPairEligibilityChecker`), gate retiro, scheduler bloqueo/reassign. Override `settlement_grace_hours` por pool. |

---

### 1.5 Compensación de efectivo entre comercios (REQ 6, caso 6.2–6.3)

**Diseño / spec:** [`antifraude-efectivo-bilateral.md`](./antifraude-efectivo-bilateral.md) §3 · [`specs/021-rendicion-proximo-local-y-saldos.md`](../specs/021-rendicion-proximo-local-y-saldos.md) fase B–C

**Informe:** si la moto cobró pedidos del Comercio A pero rindió en B, la liquidación debe mostrar quién debe a quién.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend — cobros** | ✅ | `PaymentService.applyCashCollectionOnDelivery` registra `CASH_COLLECTED` **con `business_id` del pedido** (origen del cobro). |
| **Backend — rendiciones** | ✅ | `CASH_SETTLED` registra **en qué comercio** se rindió (`business_id` del body). Solo `CONFIRMED` cuenta en destino. |
| **Backend — liquidación** | ✅ | `cash_balance_snapshot` al cerrar; `GET /api/liquidations/{id}/cash-balances` y `/matrix`. |
| **Honorarios** | 🟡 | `cash_compensation` del rider sigue separado; balance inter-comercio es vista contable para transferencias manuales (v1). |
| **Web** | ✅ | Tab **Balance de efectivo** en `PoolLiquidationsSection` — matriz admin, fila comercio, CBU admin con copiar. |
| **Workflow diario + comprobantes** | ✅ | Spec 022 — scheduler, upload S3 (prod) / local (dev), validación admin, banner comercio, matriz admin. |

---

### 1.6 Bloqueo por rendiciones pendientes / fraude (REQ 5.3, Fig. 4)

**Informe:** no rendición comprobada → bloqueo; posible marca fraudulento.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | Auto-bloqueo tras N rechazos (`PaymentService` + `CashSettlementAutoBlockIntegrationTest`); scheduler por tope vencido (`SettlementOverdueBlockScheduler`); PATCH admin `cash-settlement-blocked`. |
| **Mobile** | ✅ | Banner con hint de comercio; bloqueo de acciones CASH si `settlement_required`. |
| **Web admin** | ✅ | Toggle bloqueo/desbloqueo en roster del pool. |

---

## 2. Pools, acceso e invitaciones (REQ 1)

### 2.1 Crear pool, radio, miembros

| Feature | Backend | Web | Tests |
|---------|---------|-----|-------|
| Crear pool | ✅ `POST /api/pools` | ✅ `web/app/pools/page.tsx` | `PoolCrudIntegrationTest` |
| Radio operativo | ✅ + editar | ✅ `PoolRadiusConfigSection` | ✅ |
| Baja miembros | ✅ `DELETE .../riders|businesses` | ✅ botones “Quitar” en `PoolWorkspace` | `PoolMembershipIntegrationTest` |
| CBU honorarios | ✅ payout-details | ✅ `PoolPayoutSection`, mobile `datos-cobro` | `PayoutDetailsIntegrationTest` |

### 2.2 Invitaciones (caso 1.2)

**Informe:** ingresar email, enviar invitación, estado “pendiente de aceptación”.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `POST /api/pools/{id}/invitations?invitee_type=...&recipient_email=...` genera token; opcionalmente `EmailService.sendPoolInvitation` si SMTP configurado. |
| **Web** | 🟡 | Genera token y muestra **link copiable** (comercio y rider). **`recipient_email` no se envía desde la UI** — no hay campo de email en el formulario de invitación. |
| **Rider deep link** | 🟡 | Página puente `web/app/rider/join/` + scheme `deliverypool://join-pool`. Mobile: `JoinPoolScreen`, `parseJoinPoolUrl`. 🔬 **Validación en celular real pendiente**. |
| **Estado “pendiente”** | 🟡 | Modelo `PoolInvitation` con `consumed_at` / expiración. **No hay listado UI** de invitaciones pendientes como describe el caso 1.2. |

### 2.3 Aprobar / rechazar solicitudes de ingreso

**Informe (Definición admin, Fig. 2):** “Aprobar o rechazar solicitudes de incorporación”.

| Estado | Detalle |
|--------|---------|
| ⛔ / 🟡 | El producto usa **invitación por token** (quien tiene el link puede unirse). No hay cola de solicitudes ni approve/reject. Defendible como diseño distinto; no coincide literalmente con el informe. |

---

## 3. Pedidos (REQ 2)

### 3.1 Crear, validar, geocode, marcar listo

| Feature | Estado | Ubicación |
|---------|--------|-----------|
| Crear con dirección, ETA, notas, pago | ✅ | `CreateOrderForm`, `OrderController` |
| Rechazar sin dirección | ✅ | `OrderValidationIntegrationTest` |
| Geocode al crear | ✅ | `OrderGeocodeIntegrationTest`; flag `geocode_failed` en entidad/DTO |
| Marcar listo | ✅ | `POST /api/orders/{id}/mark-ready`, job `OrderReadyPromotionScheduler` |
| CASH / TRANSFER | ✅ | Registro en pedido; cobro solo CASH en entrega |

### 3.2 Seguimiento en mapa (caso 2.3)

| Capa | Estado | Detalle |
|------|--------|---------|
| **Dashboard operativo** | ✅ | `MapView` / `OperationsDashboard` con pedidos activos y riders (Supabase realtime). |
| **Página `/map` demo** | 🟡 | `web/app/map/page.tsx` — **datos hardcodeados**; no usar como demo de producción. |
| **Mapa ↔ lista sincronizado** | ❌ | Click en pedido no centra mapa ni viceversa (pendiente de pulido en `loquefalta.md` §15). |

### 3.3 Modificar pedido antes de asignar

**Informe (Definición comercio):** “Modificar o cancelar pedidos antes de su asignación”.

| Acción | Estado |
|--------|--------|
| Cancelar | ✅ `PATCH /api/orders/{id}/status` → `CANCELLED` desde `web/app/page.tsx` |
| **Modificar** (dirección, ETA, notas) | ❌ No hay `PUT/PATCH` de campos del pedido ni formulario de edición en web. |

### 3.4 Dirección problemática / geocode_failed (caso 2.x operativo)

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | Pedidos con `geocode_failed=true` quedan fuera del planning (`OrderJpaDao` queries). |
| **Web al crear** | 🟡 | Toast: “ubicación pendiente… reintentará automáticamente”. |
| **Web — corregir después** | ❌ | No hay pantalla para editar dirección del pedido ni “reintentar geocode” manual desde UI. |
| **Feedback en lista activa** | ❌ | No hay badge/motivo visible “ubicación pendiente” en tarjeta del pedido (solo al crear). |

### 3.5 Reportes operativos (user story §7)

**Informe:** “Reportes simples de pedidos entregados y tiempos promedio”.

| Estado | Detalle |
|--------|---------|
| ❌ | Existe historial de pedidos (`web/app/orders/history/page.tsx`) con filtros por estado. **No hay métricas de tiempos promedio** ni reportes exportables. |

---

## 4. Asignación y ruteo (REQ 3)

### 4.1 Auto-asignación al marcar listo

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `PoolAutoAssignmentService`, planning (`planning/*`), tests de integración extensos. |
| **Filtros** | ✅ | Turno + check-in (`RiderAssignmentEligibilityService`), tope efectivo, radio, fin de slot (`RefillGateEvaluator`). |
| **Comercio no asigna manual** | ✅ | 409 en pool con auto-assign (`OrderService.assertManualAssignPermitted`). |

### 4.2 Sin repartidor disponible (caso 3.3)

**Informe:** estado “En espera de repartidor” + notificación al admin.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | Pedido `READY` sin `rider_id`. Test: `PoolNoRiderAvailableIntegrationTest`. |
| **Web comercio** | ❌ | No hay mensaje explícito (“no hay motos en turno”, “tope efectivo”, etc.) en la tarjeta del pedido. |
| **Notificación admin** | ❌ | No hay push/email al admin por falta de disponibilidad. |

### 4.3 Reasignación de ruta ante pedido nuevo (caso 3.2)

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | 🟡 | Refill incremental (`RefillGateEvaluator`, `PoolAutoAssignmentService`) puede asignar más pedidos a rider con carga. **No es “recalcular ruta visible”** como en el caso manual del informe. |
| **Mobile** | 🟡 | Mapa/ruta por pedido (`PedidoMapView`); no hay UX de “tu ruta cambió” multi-parada unificada. |

### 4.4 Reasignación manual y reintento de planificación

| Feature | Backend | Web |
|---------|---------|-----|
| Job pedidos `ASSIGNED` estancados | ✅ `OrderReassignService`, scheduler | — |
| Reassign manual admin | ✅ `POST /api/orders/{id}/reassign` | ❌ **Sin botón en UI** |
| Forzar corrida planning | ✅ `POST /api/pools/{id}/planning/run` (ROLE_ADMIN) | ❌ **Sin botón en UI** |
| Métricas última corrida | ✅ `GET /api/pools/{id}/planning/metrics` | ❌ Sin panel |

---

## 5. App repartidor (REQ 4)

### 5.1 Auto-asignación (informe actualizado)

**Informe (REQ 4, mayo 2026):** el repartidor recibe notificaciones, ve el detalle y marca hitos (asignado, en viaje, entregado). **Ya no menciona aceptar/rechazar.**

| Estado | Detalle |
|--------|---------|
| ✅ | Alineado con `pool-operativa.md`: auto-assign obligatorio; incidencias reemplazan el rechazo justificado. |

**Nota:** los casos de prueba 3.1 y 4.1 aún esperan estado “En viaje” inmediatamente tras assign; en código el primer estado es `ASSIGNED`.

### 5.2 Notificaciones push de asignación (caso 4.1)

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `NotificationService.notifyOrderAssigned` tras assign; `ExpoPushClient`; tests `NotificationServiceTest`. |
| **Mobile** | 🟡 | `push-notification.service.ts` registra token en `PATCH /api/riders/me/push-token`. 🔬 Falta verificar recepción con app cerrada / Expo Go / dispositivo físico. |
| **Recordatorio check-in** | ✅ | `ShiftCheckInReminderScheduler` + push. |
| **No-show → admin email** | 🟡 | `EmailService.sendShiftNoShowAdminAlert` si SMTP configurado. |

### 5.3 Estados del pedido e incidencias (caso 4.2)

| Feature | Estado | Ubicación |
|---------|--------|-----------|
| ASSIGNED → IN_TRAVEL → DELIVERED | ✅ | `PedidosScreen` + `OrderCommandService` (online y offline) |
| Reportar incidencia | ✅ | `POST /api/orders/{id}/incidents` → cancela sin penalizar rider |
| Listado incidencias admin | ✅ | `PoolIncidentsSection` en `PoolAdminWorkspace` |
| **Incidencias visibles al comercio** | ❌ | Solo admin del pool; el comercio ve pedido `CANCELLED` sin contexto |
| **Notificar comercio por incidencia** | ❌ | Caso 4.2 espera notificación + pedido “pausado”; implementación cancela |

### 5.4 Registro offline de estados

**Informe (user story §4 + § Tolerancia a Pérdidas de Conexión):** cola local, snapshots optimistas, reconciliación al reconectar.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Mobile — cola** | ✅ | `OfflineMutationStore`, `OfflineSyncEngine`, `OrderCommandService` |
| **Mobile — UI** | ✅ | `OfflineSyncBanner`, chips “Pendiente de envío”, modal de conflicto |
| **Mobile — integración** | ✅ | `DeliverySyncContext` (NetInfo, flush en reconexión) |
| **Tests** | ✅ | Jest: `offline-sync-engine`, `order-commands`, `mutation-store`, etc. |
| **Exclusiones (informe)** | ✅ | Rendición efectivo y GPS solo online — coherente con código |
| **Validación campo** | 🔬 | Falta prueba manual con red intermitente en dispositivo real |

**Referencia:** [`mobile-offline-sync.md`](./mobile-offline-sync.md), [`specs/019-mobile-offline-sync.md`](../specs/019-mobile-offline-sync.md).

### 5.5 Disponibilidad libre / ocupado

| Capa | Estado | Detalle |
|------|--------|---------|
| **Backend** | ✅ | `PATCH /api/riders/{id}/availability` |
| **Mobile** | 🟡 | Según `mobile-pendientes.md`: check-in **no activa** automáticamente `available`; flujo híbrido parcial en “Mi pool”. |

---

## 6. Liquidaciones (REQ 6)

### 6.1 CRUD, cierre, snapshot

| Feature | Estado | Ubicación |
|---------|--------|-----------|
| CRUD liquidación | ✅ | `LiquidationService`, `LiquidationController` |
| Cierre con `HonorarioSnapshot` | ✅ | Spec 010; test idempotente |
| Preview honorarios | ✅ | `HonorarioService`, web `PoolLiquidationsSection` |
| Efectivo cobrado vs rendido (totales) | ✅ | `LiquidationSummaryDTO` |

### 6.2 Periodicidad

**Informe:** liquidaciones “diarias o semanales” (user story §6); **caso 6.1 renombrado a semanal** (paso 1 aún dice “cierre del día” — inconsistencia editorial).

| Estado | Detalle |
|--------|---------|
| 🟡 | Solo **cierre automático semanal** (`LiquidationPeriodScheduler`, cron lunes 00:05). Creación manual de períodos deshabilitada por defecto en UI admin. **No hay modo diario**. |

### 6.3 Compensación automática por faltante (caso 6.3)

| Estado | Detalle |
|--------|---------|
| 🟡 | Descuento vía `cash_compensation` en línea de honorario del rider. **No** el circuito completo de faltante de rendición + compensación inter-comercio descrito en §1.5. |

### 6.4 Compensación diaria hub con comprobantes (caso 6.2 operativo)

**Informe / producto:** al fin del día, comercios con saldo positivo transfieren al admin; el admin valida y redistribuye a comercios con saldo negativo, dejando comprobante.

| Capa | Estado | Detalle |
|------|--------|---------|
| **Cálculo balance** | ✅ | Spec 021 — `CashBalanceService`, tab Balance de efectivo. |
| **CBU admin / comercios** | ✅ | Spec 017 — `GET /api/pools/{id}/payout-info`. |
| **Hora de corte configurable** | ✅ | `PoolCashCompensationConfigSection` + `PATCH /cash-compensation-config`. |
| **Upload comprobante comercio → admin** | ✅ | `POST /cash-compensation/transfers/{id}/proof` + banner en `/`. |
| **Validación admin + distribución saliente** | ✅ | `PoolDailyCashCompensationSection` — review, outbound proof, cierre. |
| **Banner en vista principal** | ✅ | `PendingDailyCashCompensationBanner` en `web/app/page.tsx`. |

**Spec:** [`022-compensacion-diaria-comprobantes.md`](../specs/022-compensacion-diaria-comprobantes.md)

---

## 7. Costos del servicio / honorarios (REQ 7)

### 7.1 Motor α + dinámico por entregas

| Feature | Estado | Tests |
|---------|--------|-------|
| Config α y $/h por pool | ✅ | `PoolHonorarioConfigSection`, spec 008 |
| Preview y cierre | ✅ | Specs 009–011 |
| Casos borde informe | ✅ | `HonorarioInformeBoundaryIntegrationTest` (T-B6, T-B20), `HonorarioReq71IntegrationTest`, reassign T-B48 |

### 7.2 Distribución al cierre (caso 7.2)

| Capa | Estado |
|------|--------|
| API | ✅ `LiquidationClosedDistributionIntegrationTest` |
| Web | ✅ `PoolLiquidationsSection` |
| E2E | ✅ `web/e2e/liquidacion-distribucion.spec.ts` |

### 7.3 Historial y export CSV (caso 7.3 — renombrado)

**Informe (mayo 2026):** “Visualización del historial de costos” + descarga CSV.

| Estado | Detalle |
|--------|---------|
| 🟡 listado | Períodos cerrados visibles en `PoolLiquidationsSection`. |
| ❌ export | **No hay** botones Export CSV ni endpoints de exportación. |

---

## 8. Notificaciones y email

| Evento | Backend | Web | Mobile | SMTP requerido |
|--------|---------|-----|--------|----------------|
| Push al assign | ✅ | — | 🔬 | — |
| Push recordatorio check-in | ✅ | — | 🔬 | — |
| Email invitación pool | ✅ | 🟡 sin email en form | — | Sí |
| Email liquidación cerrada | ✅ | — | — | Sí |
| Email no-show admin | ✅ | — | — | Sí |
| Admin: sin repartidor | ❌ | — | — | — |
| Comercio: incidencia / rendición | ❌ | — | — | — |
| Push: tope de efectivo alcanzado | ❌ | — | ❌ | — |

Config: `EmailProperties`, `NotificationProperties`, variables SMTP en `.env`.

---

## 9. Auth, roles y onboarding

| Feature | Estado | Detalle |
|---------|--------|---------|
| JWT Supabase + roles | ✅ | `SecurityConfig`, `AppJwtAuthenticationConverter` |
| Login/registro web | ✅ | `web/app/login`, `register` |
| Join comercio | ✅ | `web/app/pools/join` |
| Join rider | 🟡 | API + mobile; deep link 🔬 |
| Editar perfil comercio | 🟡 | `PUT /api/businesses/{id}` existe; **solo UI de alta** (`businesses/create`). Sin pantalla “Mi local” para editar nombre/dirección/teléfono. |
| Editar perfil rider | 🟡 | Parcial en `MiPerfilScreen`; pendientes menores en `mobile-pendientes.md` |

---

## 10. Realtime, arquitectura y pruebas

### 10.1 Realtime

| Componente | Estado |
|------------|--------|
| Web Supabase `orders` + `riders` | ✅ `use-delivery-realtime.ts` |
| Mobile Supabase | ✅ `supabase-realtime.service.ts` (spec 015) |
| STOMP legacy | 🟡 Deprecado; verificar que no queden referencias activas en flujos principales |
| Redis (arq. candidata 1 del informe) | ⛔ No implementado; se eligió Supabase (arq. 2) |

### 10.2 Infraestructura

| Feature | Estado |
|---------|--------|
| Terraform AWS (ECS, ALB, ECR) | ✅ `infra/` |
| Supabase vars en ECS | ✅ `infra/supabase.tf` |

### 10.3 Plan de pruebas del informe

| Ítem informe | Estado |
|--------------|--------|
| JUnit backend (Auth, Pool, Order, Payment, controllers) | ✅ 118+ tests (`mvn test`) |
| Cobertura 80 % controllers | ❌ Meta stretch; no verificada en CI |
| Jest + React Testing Library (web) | ❌ No configurado; solo Playwright E2E puntual |
| Jest mobile (offline) | ✅ Spec 019 |
| Pruebas con usuarios (§ Pruebas con Usuarios) | 🔬 Metodología documentada en informe; ejecución manual del equipo |
| E2E dispositivo físico (push, deep link, offline) | 🔬 Pendiente |

---

## 11. Fuera de alcance decidido (defensa)

Estos ítems **figuran en el informe** pero el equipo los excluyó conscientemente (`informe-alcance.md`, spec 017):

| Tema | Motivo |
|------|--------|
| Pasarela de pagos / conciliación bancaria | Solo registro CASH/TRANSFER; honorarios pagados fuera vía CBU |
| Export CSV liquidación/honorarios (caso 7.3) | Opcional en informe; CSV sería quick win si se prioriza |
| Redis + Cognito (arq. candidata 1) | MVP con Supabase |
| Cobertura 80 % controllers | Stretch goal académico |
| Workflow approve/reject de ingreso (Fig. 2) | Modelo por invitación con token |

**Ya no aplica como gap de alcance:** aceptar/rechazar pedido (eliminado de REQ 4 en informe actual).

---

## 12. Priorización sugerida

### Alta (impacto en defensa antifraude + REQ 5–6)

1. UI tope de efectivo (crear/editar pool) + propagación a riders.
2. Vista admin saldos de efectivo por repartidor.
3. Rendición bilateral con confirmación del comercio.
4. Compensación inter-comercio en liquidación (aunque sea vista read-only).
5. Mensajes claros en web para pedidos `READY` sin asignar.

### Media (alineación casos de prueba manuales)

6. Incidencias visibles al comercio + notificación (caso 4.2).
7. Reassign manual + botón “Reintentar asignación” en admin web.
8. Editar pedido / corregir geocode desde UI.
9. Campo email en invitaciones web.
10. Notificación admin sin repartidor (caso 3.3).
11. Corregir estados esperados en casos 3.1 y 4.1 (`ASSIGNED` vs “En viaje”).

### Baja / pulido

12. Export CSV liquidación/honorarios (caso 7.3).
13. Reportes tiempos promedio.
14. Mapa ↔ lista sincronizado.
15. Limpiar `/map` demo o mover a `/dev`.
16. Jest/RTL web o ampliar Playwright.
17. Validación manual push + deep link + offline en dispositivo.

---

## 13. Referencias de código (punto de partida)

| Área | Archivos clave |
|------|----------------|
| Efectivo / pagos | `PaymentService.java`, `PaymentController.java`, `ModalLiquidarEfectivo.tsx` |
| Pools | `PoolService.java`, `web/app/pools/page.tsx`, `PoolAdminWorkspace.tsx` |
| Asignación | `PoolAutoAssignmentService.java`, `planning/*`, `PoolController` (`planning/run`) |
| Incidencias | `OrderIncidentService.java`, `PoolIncidentsSection.tsx` |
| Liquidaciones | `LiquidationService.java`, `PoolLiquidationsSection.tsx`, `LiquidationPeriodScheduler.java` |
| Honorarios | `HonorarioService.java`, `PoolHonorarioConfigSection.tsx` |
| Mobile rider | `PedidosScreen.tsx`, `JoinPoolScreen.tsx`, `push-notification.service.ts` |
| Offline mobile | `mobile/src/offline/*`, `DeliverySyncContext.tsx`, `OfflineSyncBanner.tsx` |
| Invitación rider | `web/app/rider/join/RiderJoinClient.tsx`, `mobile/src/utils/join-pool-url.ts` |
| Tests informe | `PaymentServiceIntegrationTest`, `PoolNoRiderAvailableIntegrationTest`, `HonorarioInformeBoundaryIntegrationTest`, `web/e2e/liquidacion-distribucion.spec.ts`, `mobile/__tests__/offline-sync-engine.test.ts` |

Verificación rápida:

```bash
cd api && mvn test
cd web && npm run build && npm run test:e2e   # E2E opcional
cd mobile && npm test && npx tsc --noEmit
```

---

*Generado para cruzar el informe del 3er ciclo con el estado real del repositorio. Actualizar tras cerrar pendientes de alta prioridad.*
