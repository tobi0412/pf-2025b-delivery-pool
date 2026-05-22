# Spec 023 — Rendición en próximo local antes de exclusión

**Estado:** ✅ implementado (mayo 2026)  
**Docs:** [`antifraude-efectivo-bilateral.md`](../documentacion/antifraude-efectivo-bilateral.md) §5.4, §8 · [`021`](./021-rendicion-proximo-local-y-saldos.md) · [`007`](./007-reassign-pedidos-abandonados.md)  
**REQ:** 5 · Fig. 4 · Caso **5.2** (informe 3er ciclo)

## Objetivo

Cambiar el comportamiento cuando un repartidor **supera el tope de efectivo en mano**: en lugar de **excluirlo de inmediato** del planning para pedidos CASH, darle una **ventana operativa** para rendir en el **próximo local indicado** (spec 021). Solo si **no cumple** en ese punto de la ruta, **excluirlo** y **reasignar** los pedidos afectados a otro rider.

Esta spec **no reemplaza** el circuito bilateral (020), la sugerencia de local (021) ni el bloqueo por fraude/rechazos repetidos.

---

## Comportamiento actual (mayo 2026)

### Resumen

| Capa | Qué pasa hoy cuando `current_cash_amount >= cash_limit` |
|------|--------------------------------------------------------|
| **API / planning** | `PlanningPairEligibilityChecker` rechaza parejas rider–pedido **CASH** si `current + monto_pedido > tope` → motivo `cash_limit`. |
| **Assign manual** | `OrderService.assignRider` misma regla para CASH; además rechaza todo si `cash_settlement_blocked`. |
| **Flags rider** | `settlement_required: true` en `GET /riders/me` y cash-balance. |
| **Mobile** | Banner + `guardCashAction` bloquea acciones sobre pedidos CASH hasta rendir. |
| **Sugerencia** | `GET /settlement-suggestion` + enforcement B3: solo puede rendir en el comercio indicado. |
| **Escalada** | `SettlementOverdueBlockScheduler`: tras **24 h** sobre tope sin regularizar → `cash_settlement_blocked = true` (sin assign de ningún pedido). |

### Matiz importante

La exclusión **no es total** desde el primer momento:

- Pedidos **no CASH** siguen siendo elegibles en planning (salvo `cash_settlement_blocked`).
- La exclusión inmediata aplica a **nuevos pedidos CASH** que empeorarían el saldo.
- El rider **conserva** pedidos activos ya asignados; mobile le impide avanzar en acciones CASH hasta rendir.

### Limitación operativa

El rider puede quedar **varado**: tiene efectivo de más, sabe dónde rendir (021), pero **no recibe** un pedido nuevo que lo lleve a ese local si el optimizador ya lo excluyó por tope. Depende de que **ya tenga** un retiro en ruta hacia el comercio sugerido, o que vaya por iniciativa propia.

La propuesta de esta spec alinea **assign + rendición**: el sistema le da **una oportunidad en el próximo local** antes de cortar asignaciones y reasignar.

---

## Comportamiento propuesto

### Estados del rider (efectivo)

```mermaid
stateDiagram-v2
  [*] --> NORMAL: saldo bajo tope
  NORMAL --> SETTLEMENT_DUE: current >= limit
  SETTLEMENT_DUE --> NORMAL: rendición CONFIRMED baja saldo
  SETTLEMENT_DUE --> SETTLEMENT_BLOCKED: no rindió en ventana / incumplimiento
  SETTLEMENT_BLOCKED --> NORMAL: admin desbloquea o rendición confirmada
  SETTLEMENT_BLOCKED --> [*]: baja del pool (fuera de alcance)
```

| Estado | Nuevo campo / flag propuesto | Efecto en assign |
|--------|------------------------------|------------------|
| `NORMAL` | — | Reglas actuales. |
| `SETTLEMENT_DUE` | `settlement_due_at`, `settlement_due_business_id` | **Gracia:** no excluir por `cash_limit` si el pedido contribuye a cumplir rendición en el local indicado (ver §3). |
| `SETTLEMENT_BLOCKED` | Reutilizar `cash_settlement_blocked` + auditoría | Sin assign; **reassign** pedidos elegibles (§4). |

`settlement_required` puede seguir significando “debe rendir”; `SETTLEMENT_DUE` es la fase con gracia operativa.

### Flujo operativo

```mermaid
sequenceDiagram
  participant P as Planning
  participant R as Rider
  participant M as Mobile
  participant B as Comercio sugerido

  Note over R: Cobro CASH → supera tope
  P->>R: settlement_due (local X, deadline)
  M->>R: Banner "Rendí en X al retirar próximo pedido"
  alt Tiene retiro en X en ruta activa
    R->>B: Llega a retiro
    M->>R: Gate: rendir antes de marcar retirado
    R->>B: POST cash-settlement PENDING
    B->>R: CONFIRMED → vuelve a NORMAL
  else Planning asigna pedido con pickup en X
    P->>R: Assign (excepción gracia)
    R->>B: Retiro + rendición obligatoria
  else No cumple antes del deadline
    P->>P: SETTLEMENT_BLOCKED
    P->>P: Reassign pedidos CASH elegibles
  end
```

---

## Reglas de negocio propuestas

### 1. Entrada a `SETTLEMENT_DUE`

Al registrar un cobro CASH (o al detectar saldo ≥ tope):

1. Setear `cash_limit_exceeded_at` (ya existe).
2. Calcular `settlement_due_business_id` vía `SettlementSuggestionService` (prioridad `NEXT_PICKUP` → deuda → admin).
3. Setear `settlement_due_deadline_at` = now + **gracia configurable** (propuesta default: **2 h**, pool-level override opcional).
4. Exponer en `RiderDTO`: `settlement_due_business_id`, `settlement_due_business_name`, `settlement_due_deadline_at`.

### 2. Planning durante la gracia (`SETTLEMENT_DUE`)

Reemplazar la exclusión inmediata por `cash_limit` con:

| Tipo pedido | Regla propuesta |
|-------------|-----------------|
| **CASH — pickup en comercio sugerido** | **Permitir** assign aunque supere tope (el retiro es el momento de rendición). |
| **CASH — pickup en otro comercio** | **Rechazar** (`cash_limit` o nuevo motivo `settlement_due_wrong_pickup`). |
| **CASH — empeora saldo sin ruta al sugerido** | **Rechazar** (igual que hoy). |
| **No CASH** | **Permitir** (igual que hoy). |
| **Pedidos ya ASSIGNED / IN_TRAVEL** | **No desasignar** automáticamente en entrada a gracia. |

Implementación sugerida: extender `PlanningPairEligibilityChecker` con rama `settlementDueAllows(agent, shipment)`.

### 3. Gate en mobile / API al retirar

En el comercio `settlement_due_business_id`, **antes** de confirmar retiro (`pickup` / transición equivalente):

- Si `SETTLEMENT_DUE` y no hay rendición `PENDING` ni `CONFIRMED` reciente que baje el saldo:
  - **Bloquear** avance del pedido.
  - Mostrar modal rendición (comercio fijo B3, monto sugerido).
- Si hay `PENDING`: permitir retiro solo con copy “Esperá confirmación del comercio” **o** bloquear hasta confirmación (decisión §6).

### 4. Incumplimiento → bloqueo + reassign

Disparadores de paso a `SETTLEMENT_BLOCKED`:

| Trigger | Descripción |
|---------|-------------|
| **T1 — Deadline** | `now > settlement_due_deadline_at` sin rendición `CONFIRMED` que deje saldo < tope. |
| **T2 — Visita sin rendir** | Rider marcó retiro/entrega en comercio sugerido sin haber creado rendición (si se implementa detección). |
| **T3 — Rechazo** | Rendición `REJECTED` y saldo sigue ≥ tope (refuerzo de 020). |

Acciones al bloquear:

1. `cash_settlement_blocked = true` (o flag dedicado mapeado al existente).
2. **Reassign** (spec 007) pedidos del rider en estados reasignables:
   - `READY` / `ASSIGNED` **CASH** sin retiro confirmado.
   - Opcional: pedidos `IN_TRAVEL` CASH según política pool (recomendación: **no** reassign en tránsito; solo nuevos/ready).
3. Notificar rider + admin pool.
4. Registrar evento compliance (`RiderComplianceService`).

### 5. Salida de bloqueo

Igual que hoy:

- Rendición `CONFIRMED` que baje saldo bajo tope → limpiar flags y reingreso a planning.
- Admin desbloqueo manual (auditoría).

---

## Cambios por capa (cuando se implemente)

### Backend

| Componente | Cambio |
|------------|--------|
| `Rider` + migración | `settlement_due_business_id`, `settlement_due_deadline_at` (nullable). |
| `RiderCashBalanceHelper` | Distinguir `settlement_required` vs fase `SETTLEMENT_DUE`. |
| `PlanningPairEligibilityChecker` | Lógica de gracia §2. |
| `OrderService` | Gate pickup en comercio sugerido; alinear assign manual con gracia. |
| `PaymentService` | Al confirmar rendición, limpiar `settlement_due_*`. |
| `SettlementGraceScheduler` (nuevo) | Evaluar T1; invocar reassign + block. |
| `PoolAutoAssignmentService` / reassign | Integrar reassign masivo al bloquear. |

### Mobile

| Pantalla | Cambio |
|----------|--------|
| Banner | “Rendí en **{X}** al próximo retiro · quedan {tiempo}” |
| Retiro en comercio sugerido | Gate rendición antes de continuar |
| Pedidos CASH en otro local | Mensaje: “Primero rendí en {X}” |

### Web admin

| Vista | Cambio |
|-------|--------|
| Roster pool | Columna “Rendición pendiente (gracia)” + deadline |
| Acción manual | Forzar bloqueo / extender gracia |

---

## Configuración propuesta

| Propiedad | Default | Descripción |
|-----------|---------|-------------|
| `app.cash-settlement.grace-enabled` | `true` | Activa spec 023 (false = comportamiento actual). |
| `app.cash-settlement.grace-hours` | `2` | Horas desde superar tope hasta bloqueo T1. |
| `app.cash-settlement.require-settlement-before-pickup-at-due-business` | `true` | Gate §3. |
| `app.cash-settlement.reassign-on-block` | `true` | Reassign automático §4. |
| `Pool.settlement_grace_hours` | null → global | Override por pool (opcional). |

Coexistencia con `overdue-block-hours` (24 h): la gracia corta (**2 h**) actúa **antes**; el scheduler de 24 h queda como red de seguridad o se unifica en implementación.

---

## Decisiones adoptadas (mayo 2026)

| # | Tema | Elección |
|---|------|----------|
| D1 | ¿Permitir retiro con rendición `PENDING`? | **Sí** (menos fricción; 020 ya auditado) |
| D2 | ¿Assign pedido CASH al sugerido aunque no “necesite” el monto? | **Solo si hay pedido real** en ese comercio |
| D3 | ¿Reassign pedidos `IN_TRAVEL`? | **No** en v1 |
| D4 | ¿Pedido CASH al sugerido puede exceder tope en assign? | **Sí** — el tope es pre-rendición |
| D5 | Unificar con `NEAREST` (021 §5.2 prio 3) | **Fase 2** de 023 |

---

## Criterios de aceptación

| ID | Criterio | Estado |
|----|----------|--------|
| G1 | Rider supera tope → entra `SETTLEMENT_DUE` con comercio sugerido y deadline; **sigue** elegible para pickup en ese comercio. | ✅ |
| G2 | Rider supera tope → **no** recibe CASH con pickup en otro comercio. | ✅ |
| G3 | Al retirar en comercio sugerido sin rendición → mobile/API bloquean avance. | ✅ |
| G4 | Rendición confirmada → saldo bajo tope → vuelve a planning normal. | ✅ |
| G5 | Deadline vencido sin confirmar → bloqueo + reassign de pedidos CASH elegibles + otro rider los recibe. | ✅ |
| G6 | Con `grace-enabled=false`, comportamiento idéntico al actual (tests de regresión). | ✅ |

### Tests

- `SettlementGraceIntegrationTest` — G1–G5
- `SettlementGraceDisabledIntegrationTest` — G6
- `PlanningPairEligibilityCheckerTest` — gracia en matriz de rechazos
- `PaymentServiceIntegrationTest` — clear due tras confirmación

---

## Decisiones abiertas (histórico)

<details>
<summary>Tabla original de la propuesta</summary>

| # | Tema | Opciones | Recomendación |
|---|------|----------|---------------|
| D1 | ¿Permitir retiro con rendición `PENDING`? | A) Sí · B) Bloquear hasta `CONFIRMED` | **A** |
| D2 | ¿Assign pedido CASH al sugerido aunque no “necesite” el monto? | Solo si ya hay pedido en cola vs forzar dispatch | **Solo si hay pedido real** |
| D3 | ¿Reassign pedidos `IN_TRAVEL`? | Sí / No | **No** en v1 |
| D4 | ¿Pedido CASH al sugerido puede exceder tope en assign? | Sí / No | **Sí** |
| D5 | Unificar con `NEAREST` (021 §5.2 prio 3) | Implementar NEAREST | **Fase 2** |

</details>

---

## Fuera de alcance (v1 de 023)

- Rendición offline en el gate (sigue excluida).
- Geofence automático “llegó al local” sin acción del rider.
- Cambiar enforcement B3 (sigue obligatorio el comercio sugerido).
- Exclusión permanente del pool / antecedentes penales (informe futuro).

---

## Impacto en documentación existente

Al implementar, actualizar:

- `documentacion/antifraude-efectivo-bilateral.md` §5.4 y §8 (reemplazar “excluir de inmediato” por flujo gracia).
- `specs/021` § “Integración assign” — referenciar 023.
- `documentacion/pendientes-3er-ciclo.md` — ítem assign 🟡 → ✅.
- `documentacion/optimizador.md` — motivo `settlement_due_*` en matriz de rechazos.

---

## Commits sugeridos (cuando se implemente)

```text
feat(spec-023): modelo settlement_due y API flags
feat(spec-023): planning gracia pickup en comercio sugerido
feat(spec-023): gate retiro mobile + scheduler bloqueo/reassign
test(spec-023): integración gracia y regresión cash_limit legacy
docs: spec 023 rendición en próximo local antes de exclusión
```

---

*Implementado — mayo 2026. Depende de specs 020 (bilateral) y 021 (sugerencia + B3).*
