# Alcance vs informe académico (Grupo 04)

Referencia: `Grupo04-2doCiclo (1).pdf` (REQ 1–7, casos §30–31).  
Este documento cruza cada requerimiento del informe con lo implementado en el repo y las decisiones explícitas **fuera de alcance**.

**Última revisión:** mayo 2026.

---

## Decisiones de producto (fijas)

| Tema | En el informe | En este sistema |
|------|---------------|-----------------|
| Transferencia cliente ↔ comercio | Medio de pago | Solo **registro** (`payment_method` `CASH` / `TRANSFER`); cobro en entrega vía `PaymentService` sin pasarela |
| Pago de honorarios | Liquidación cooperativa | **Cálculo y cierre en sistema**; transferencias bancarias **fuera** (CBU admin + CBU por rider) |
| Aceptar / rechazar pedido (REQ 4) | Flujo explícito | **Fuera de alcance** en pool cooperativo: auto-assign, sin rechazo discrecional |
| Estado “listo” | Dispara asignación | `READY` (botón “Marcar listo” o job al vencer `estimated_ready_time`); planificación solo asigna `READY` |
| Liquidación semanal | Períodos y cierre | `LiquidationPeriodScheduler` activo por defecto (`LIQUIDATION_AUTO_CLOSE_ENABLED` default `true`) |

---

## REQ 1 — Pools

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| 1.1 Crear pool | ✅ | API + web; `PoolCrudIntegrationTest` |
| 1.2 Invitar / unir comercio y rider | ✅ | Join pool, turnos al unir rider |
| 1.3 Baja de integrante | ✅ | `DELETE` riders/businesses + UI web “Quitar”; `PoolMembershipIntegrationTest` |
| CBU para pagos de honorarios | ✅ | Spec 017; `PATCH` payout-details, `GET` payout-info |

---

## REQ 2 — Pedidos

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| Crear pedido con dirección | ✅ | Geocode opcional (`OrderGeocodeIntegrationTest`) |
| 2.2 Sin dirección rechazado | ✅ | `OrderValidationIntegrationTest` |
| Marcar listo / auto al ETA | ✅ | `POST /api/orders/{id}/mark-ready`, `OrderReadyPromotionScheduler` |
| Método de pago efectivo / transferencia | ✅ | Web `CreateOrderForm`; registro en pedido |

---

## REQ 3 — Asignación

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| Auto-asignación en pool | ✅ | `PoolAutoAssignmentService`, tests planning |
| Sin asignación manual comercio | ✅ | 409 en pool con auto-assign |
| 3.3 Sin rider disponible | ✅ | Pedido `READY` sin asignar si no hay riders o están no disponibles; `PoolNoRiderAvailableIntegrationTest` |
| Filtro por turno / check-in | ✅ | Spec 004 |

---

## REQ 4 — App repartidor

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| Aceptar / rechazar pedido | ❌ fuera | Diseño pool: ver `pool-operativa.md` §5.10 |
| Ver pedidos / rutas / check-in | ✅ | Mobile + specs 003–004 |
| Datos de cobro (CBU) | ✅ | `mobile/app/datos-cobro.tsx` |

---

## REQ 5 — Efectivo y rendición

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| 5.2 Tope de efectivo | ✅ | `PaymentServiceIntegrationTest` |
| 5.3 Bloqueo por rendición | ✅ | `cash_settlement_blocked` + mismo test |
| Transferencia registrada | ✅ | Sin movimiento de caja en `PaymentService` |

---

## REQ 6 — Liquidaciones

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| CRUD liquidación | ✅ | `LiquidationService` |
| Cierre con snapshot honorarios | ✅ | `close` persiste `HonorarioSnapshot` |
| Cierre automático semanal | ✅ | `LiquidationPeriodScheduler` + test |
| Export PDF/CSV historial | ❌ fuera | REQ 7.3 opcional en informe |

---

## REQ 7 — Costos del servicio (honorarios)

| Caso / ítem | Estado | Notas |
|-------------|--------|--------|
| 7.1 Reparto α + dinámico por entregas | ✅ | `HonorarioReq71IntegrationTest` (escala H1: horas de slot) |
| Preview / costos por comercio | ✅ | API + web spec 011 |
| T-B6 límite `period_end` | ✅ | `HonorarioInformeBoundaryIntegrationTest` |
| T-B20 redondeo 3 comercios | ✅ | mismo archivo |
| T-B48 reassign y \(n_b\) | ✅ | entrega cuenta para el comercio; rider final en pedido |
| Penalizaciones / ajustes | ✅ | Spec 012 |
| 7.2 UI distribución al cierre | ✅ | Web `PoolLiquidationsSection`; API `LiquidationClosedDistributionIntegrationTest`; E2E `web/e2e/liquidacion-distribucion.spec.ts` |

---

## Tests automatizados añadidos (cierre gaps)

| Área | Clase de test |
|------|----------------|
| Pagos / transferencia / tope | `PaymentServiceIntegrationTest` |
| CBU | `PayoutDetailsIntegrationTest` |
| Scheduler liquidación | `LiquidationSchedulerIntegrationTest` |
| Membresía pool | `PoolMembershipIntegrationTest` |
| Honorario informe | `HonorarioReq71IntegrationTest`, `HonorarioInformeBoundaryIntegrationTest` |
| Validación pedido | `OrderValidationIntegrationTest` |
| Pool CRUD | `PoolCrudIntegrationTest` |
| Sin rider (REQ 3.3) | `PoolNoRiderAvailableIntegrationTest` |
| Distribución al cierre (REQ 7.2) | `LiquidationClosedDistributionIntegrationTest` |
| UI liquidación cerrada (REQ 7.2) | `web/e2e/liquidacion-distribucion.spec.ts` (`npm run test:e2e` en `web/`) |

Verificación: `cd api && mvn test`; `cd web && npm run test:e2e`.

---

## Fuera de alcance documentado (defensa)

- Pasarela de pagos y conciliación bancaria de honorarios o pedidos.
- Flujo aceptar/rechazar pedido en pool cooperativo.
- Tests E2E en dispositivo físico (validación manual).
- Cobertura 80 % de controllers (meta stretch).

---

## Referencias

- [`web-checklist.md`](./web-checklist.md) — pendientes web para cerrar flujos REQ 1–7 (UI)
- [`implementacion-checklist.md`](./implementacion-checklist.md) — detalle por documento de diseño
- [`specs/checklist.md`](../specs/checklist.md) — specs 001–017
- [`honorario.md`](./honorario.md) — motor de honorarios y política H1
