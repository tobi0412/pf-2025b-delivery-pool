# Spec 012 — Penalizaciones y ajustes de honorario

**Estado:** pendiente  
**Docs:** [`honorario.md`](../documentacion/honorario.md) §6

## Objetivo

Catálogo `RiderHonorarioAdjustment` y reglas automáticas (no-show, late cancel, abandoned order) integradas en cierre de liquidación.

## Prerrequisitos

- Spec 010, 004, 007.

## Entregables

### Backend

- [ ] Entidad `RiderHonorarioAdjustment`: type, code, amount, rider_id, liquidation_id?, order_id?, notes.
- [ ] Automáticos:
  - [ ] `SHIFT_NO_SHOW` — booking sin check-in.
  - [ ] `SHIFT_LATE_CANCEL` — cancelación dentro ventana antelación.
  - [ ] `ORDER_ABANDONED` — opcional si reassign por stale (config).
- [ ] Admin: `POST /api/pools/{id}/honorario-adjustments`.
- [ ] `HonorarioService`: neto = bruto − Σ penalizaciones + Σ bonos − compensación efectivo.
- [ ] Anti-doble descuento CASH (B40).
- [ ] Incidencia válida **no** genera penalización (006).

### Web

- [ ] Listar ajustes en detalle liquidación / rider.

## Criterios de aceptación

1. No-show en spec de prueba → 0 horas + registro penalización si monto configurado.
2. Snapshot cerrado incluye `adjustments[]`.
3. Tests T-B36, T-B40, T-B48.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Honorario*','*Adjustment*'
```

## Commit sugerido

```text
feat(spec-012): penalizaciones y ajustes en honorario neto
```
