# Spec 020 — Rendición bilateral de efectivo (antifraude)

**Estado:** ✅ implementado (mayo 2026)  
**Docs:** [`antifraude-efectivo-bilateral.md`](../documentacion/antifraude-efectivo-bilateral.md), Fig. 4 informe, REQ 5, caso 5.3

## Objetivo

Reemplazar la rendición **unilateral** por un workflow **bilateral**: el repartidor solicita rendir → el comercio **confirma o rechaza** → recién entonces baja el efectivo en mano y cuenta para liquidación.

## Prerrequisitos

- Spec **017** (CBU, liquidación semanal).
- `PaymentService`, `PaymentStatus` (`PENDING`, `CONFIRMED` ya existen).
- Notificaciones push/email (spec **016**) — reutilizar para avisos de rendición.

## Alcance por fases

| Fase | Contenido | Obligatoria para cerrar spec |
|------|-----------|------------------------------|
| **A** | API bilateral + reglas + tests integración | **Sí** |
| **B** | Web bandeja comercio + mobile estados pendiente | **Sí** |
| **C** | Notificaciones + bloqueo operativo mejorado | **Sí** |

Spec **021** cubre sugerencia de próximo local y matriz de saldos inter-comercio.

---

## Fase A — Backend

### Modelo de datos

Extender `Payment` (tipo `CASH_SETTLED`) o crear tabla `cash_settlement` 1:1 con `payment_id`:

| Campo | Tipo | Notas |
|-------|------|-------|
| `status` | `PENDING` \| `CONFIRMED` \| `REJECTED` | Reutilizar `PaymentStatus`; agregar `REJECTED` al enum si no existe |
| `confirmed_at` | timestamp nullable | |
| `rejected_at` | timestamp nullable | |
| `rejection_reason` | varchar nullable | |
| `confirmed_by` | FK user/business nullable | Usuario comercio que confirmó |
| `suggested_business_id` | FK nullable | Para spec 021; nullable en 020 |

Migración Flyway/Liquibase según convención del repo.

### API

| Método | Ruta | Rol | Comportamiento |
|--------|------|-----|----------------|
| `POST` | `/api/payments/cash-settlement` | Rider | Crea `CASH_SETTLED` **`PENDING`**. **No** modifica `current_cash_amount` aún. Valida monto ≤ efectivo en mano − otros PENDING. |
| `GET` | `/api/payments/cash-settlements/pending` | Comercio | Lista rendiciones `PENDING` donde `business_id` = comercio autenticado. |
| `GET` | `/api/pools/{id}/cash-settlements/pending` | Admin pool | Todas las pendientes del pool. |
| `POST` | `/api/payments/cash-settlements/{id}/confirm` | Comercio receptor | → `CONFIRMED`, resta `current_cash_amount`, set `confirmed_at`. |
| `POST` | `/api/payments/cash-settlements/{id}/reject` | Comercio receptor | Body `{ reason }` → `REJECTED`. |
| `GET` | `/api/riders/me/cash-settlements` | Rider | Historial propio (todos los estados). |

**Breaking change controlado:** el endpoint actual `POST /cash-settlement` pasa a crear `PENDING` en lugar de `CONFIRMED`. Mobile y tests deben actualizarse en la misma spec.

### Reglas de negocio

1. Máximo **1** rendición `PENDING` por rider (o consolidar montos en una solicitud).
2. Comercio y rider deben pertenecer al **mismo pool**.
3. `confirm`: idempotente si ya `CONFIRMED`.
4. `reject`: idempotente si ya `REJECTED`; no permite reject si `CONFIRMED`.
5. Monto acumulado `PENDING` + solicitado ≤ `current_cash_amount`.
6. Tras `CONFIRMED`, si `current_cash_amount` ≤ tope efectivo, rider vuelve a ser elegible en planning (reglas existentes).

### DTOs

```json
// POST cash-settlement (request — sin cambio de shape)
{ "rider_id": 1, "business_id": 2, "amount": 10000 }

// CashSettlementResponse
{
  "id": 42,
  "rider_id": 1,
  "business_id": 2,
  "amount": 10000,
  "status": "PENDING",
  "created_at": "...",
  "confirmed_at": null,
  "rejected_at": null,
  "rejection_reason": null
}
```

### Tests (JUnit)

- [ ] `CashSettlementBilateralIntegrationTest.request_createsPending_withoutLoweringCash`
- [ ] `CashSettlementBilateralIntegrationTest.confirm_lowersRiderCash_andConfirmed`
- [ ] `CashSettlementBilateralIntegrationTest.reject_keepsRiderCash`
- [ ] `CashSettlementBilateralIntegrationTest.onlyReceivingBusinessCanConfirm`
- [ ] `CashSettlementBilateralIntegrationTest.pendingAmountCannotExceedCashOnHand`
- [ ] `CashSettlementBilateralIntegrationTest.doubleConfirm_idempotent`
- [ ] Actualizar `PaymentServiceIntegrationTest` (settle ya no es inmediato CONFIRMED).

---

## Fase B — UI

### Web — comercio

- [ ] Sección **“Rendiciones pendientes”** en workspace del comercio (o pool compartido).
- [ ] Tarjeta por rendición: nombre rider, monto, hora, botones **Confirmar** / **Rechazar** (modal motivo).
- [ ] Estado vacío: “No hay rendiciones pendientes”.
- [ ] Tras acción, toast + refresco Realtime/poll.

### Web — admin

- [ ] En `PoolAdminWorkspace`: listado de rendiciones pendientes del pool (solo lectura + link a detalle).
- [ ] Indicador en roster si rider tiene rendición pendiente.

### Mobile

- [ ] `ModalLiquidarEfectivo`: tras submit, mensaje **“Pendiente de confirmación del comercio”** (no “Liquidado”).
- [ ] Pantalla o sección **“Mis rendiciones”**: lista con chips de estado.
- [ ] Banner si hay `PENDING` > 30 min: “Esperando confirmación de {comercio}”.
- [ ] Bloquear nueva rendición si ya existe una `PENDING` (UX + API).

---

## Fase C — Notificaciones y bloqueo

### Notificaciones

- [ ] Push + email al comercio cuando se crea `PENDING` (`NotificationService` + template).
- [ ] Push al rider en `confirm` y `reject`.
- [ ] Email admin si rendición `REJECTED` (opcional SMTP).

### Bloqueo operativo

- [ ] Si rider tiene rendición `PENDING` y supera tope: sigue excluido de assign CASH (planning).
- [ ] Si rendición `REJECTED` y efectivo sigue sobre tope: mantener exclusión + banner mobile con motivo.
- [ ] Documentar en API cuándo se setea `cash_settlement_blocked` automáticamente (mínimo: **no** auto en 020; manual admin; auto en spec futura).

---

## Criterios de aceptación (M1–M7)

| ID | Criterio |
|----|----------|
| M1 | Rider solicita rendición → estado `PENDING`, efectivo en mano **sin cambio** |
| M2 | Comercio confirma → `CONFIRMED`, efectivo baja, rider puede recibir assign si bajo tope |
| M3 | Comercio rechaza → `REJECTED`, efectivo sin cambio, rider informado |
| M4 | Comercio ajeno no puede confirmar (403) |
| M5 | Bandeja web muestra pendientes y permite confirmar/rechazar |
| M6 | Mobile muestra estado pendiente post-submit |
| M7 | `mvn test` verde incluyendo tests nuevos |

---

## Fuera de alcance (020)

- Sugerencia de próximo local (spec **021**).
- Matriz saldos inter-comercio en liquidación (spec **021**).
- Rendición offline.
- Pasarela de pagos.

---

## Verificación

```bash
cd api && mvn test -Dtest='*CashSettlement*','PaymentServiceIntegrationTest'
cd web && npm run build
cd mobile && npm test && npx tsc --noEmit
```

Manual:

1. Rider con $10.000 en mano → solicita rendición en Comercio B.
2. Comercio B confirma → rider queda con $0, assign habilitado.
3. Repetir con reject → rider conserva efectivo.

---

## Commit sugerido

```text
feat(spec-020): rendición bilateral de efectivo con confirmación del comercio
```

---

## Checklist post-implementación

- [ ] Actualizar [`checklist.md`](./checklist.md)
- [ ] Actualizar [`pendientes-3er-ciclo.md`](../documentacion/pendientes-3er-ciclo.md) §1.3
- [ ] Actualizar [`dinero-liquidacion.md`](../documentacion/dinero-liquidacion.md) §2 (rendición bilateral)
