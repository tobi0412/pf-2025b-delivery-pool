# Spec 010 — Cierre de liquidación con snapshot y costos por comercio

**Estado:** pendiente  
**Docs:** [`dinero-liquidacion.md`](../documentacion/dinero-liquidacion.md), [`honorario.md`](../documentacion/honorario.md)

## Objetivo

Al **cerrar** liquidación: calcular honorarios, persistir snapshot inmutable, exponer costos por comercio (REQ 7). Efectivo cobrado/rendido sigue en summary. Compensación por faltante descuenta honorario neto.

## Prerrequisitos

- Spec 009.
- `LiquidationService` existente.

## Entregables

### Backend

- [ ] Tabla/JSON `liquidation_honorario_snapshot` (ver `honorario.md` §8.4).
- [ ] `LiquidationService.close`: invoca `HonorarioService`, persiste snapshot, idempotente si ya `CLOSED`.
- [ ] Aplicar pagos `CASH_COLLECTED`/`CASH_SETTLED` del período → compensación en neto rider (un solo canal).
- [ ] `cash_settlement_blocked`: **no** pagar horas en ese período (neto horas = 0 o bloqueo explícito).
- [ ] `GET /api/liquidations/{id}/costos-comercio` — equal + dynamic + total por business.
- [ ] `GET /api/liquidations/{id}/honorarios` — desde snapshot si cerrada.
- [ ] `reconciliation_ok` en snapshot (Σ comercios ≈ costo_total).
- [ ] Tests REQ 7.1 del informe (ejemplo numérico doc).

## Criterios de aceptación

1. Cerrar liquidación dos veces → mismo snapshot (B21).
2. Comercio ve desglose coherente con preview previo.
3. Rider con faltante efectivo → neto menor, sin doble descuento (B40).
4. Liquidación abierta sigue permitiendo crear pedidos y assign.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Liquidation*','*Honorario*'
```

## Fuera de alcance

- UI web (011).
- Penalizaciones automáticas no-show (012).

## Commit sugerido

```text
feat(spec-010): snapshot de honorarios al cerrar liquidación
```
