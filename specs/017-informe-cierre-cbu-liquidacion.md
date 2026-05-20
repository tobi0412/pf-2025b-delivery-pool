# Spec 017 — Cierre gaps informe (CBU, transferencia, liquidación auto)

**Estado:** ✅ implementado (mayo 2026)  
**Docs:** [`informe-alcance.md`](../documentacion/informe-alcance.md), plan “Cierre gaps vs informe”

## Objetivo

Alinear el sistema con el informe académico en los huecos acordados: registro de transferencia, datos de cobro (CBU) para pagos fuera del sistema, liquidación semanal automática con snapshot, baja de miembros en UI, y tests de borde de honorarios.

## Alcance

### Transferencia (REQ 5)

- Web envía `payment_method` `CASH` o `TRANSFER` al crear pedido.
- `PaymentService`: cobro en entrega solo para efectivo; transferencia no genera movimiento de caja.
- Tests: tope efectivo, bloqueo `cash_settlement_blocked`.

### CBU / alias (honorarios fuera del sistema)

- Campos `payout_cbu`, `payout_alias` en `Business` y `Rider`.
- `PATCH /api/businesses/me/payout-details`, `PATCH /api/riders/me/payout-details`.
- `GET /api/pools/{id}/payout-info` (admin ve CBU de riders; comercio ve CBU del admin).
- UI: `PoolPayoutSection` (web), `datos-cobro` (mobile).

### Liquidación automática

- `LiquidationPeriodScheduler`: por pool activo, semana anterior, create + close idempotente.
- Propiedades `app.liquidation.auto-close-*`.

### Gobierno pool (REQ 1.3)

- Web: quitar rider/comercio (`DELETE` existentes).

### Tests informe

- `HonorarioReq71IntegrationTest`, `HonorarioInformeBoundaryIntegrationTest` (T-B6, T-B20, T-B48).
- `PaymentServiceIntegrationTest`, `PayoutDetailsIntegrationTest`, `LiquidationSchedulerIntegrationTest`, `PoolMembershipIntegrationTest`, `OrderValidationIntegrationTest`, `PoolCrudIntegrationTest`.

## Fuera de alcance

- Pasarela bancaria; aceptar/rechazar pedido en pool; export PDF/CSV liquidación.

## Criterios de aceptación

- [x] `mvn test` verde incluyendo tests listados arriba.
- [x] Documento `informe-alcance.md` publicado.
- [x] Checklists actualizados.

## Verificación

```bash
cd api && mvn test
cd web && npm run build
```
