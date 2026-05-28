# Spec 009 — Cálculo de honorarios y preview

**Estado:** pendiente  
**Docs:** [`honorario.md`](../documentacion/honorario.md)

## Objetivo

Implementar `HonorarioService.compute` para un período: **horas por slot cumplido** × tarifa; reparto **α** entre comercios por \(n_b\) pedidos `DELIVERED`. Endpoint preview **sin** persistir.

## Prerrequisitos

- Spec 004, 008.

## Entregables

### Backend

- [ ] `HonorarioService`:
  - [ ] `hours_billed` por rider desde bookings `COMPLETED` / check-in válido (política H1).
  - [ ] `H_r = hours × pool.hourly_rate` (todos los `VehicleType` igual).
  - [ ] `costo_total_pool = Σ H_r`.
  - [ ] `equal_share_b`, `dynamic_share_b` con α y \(n_b\) (MVP solo conteo pedidos).
  - [ ] Fallback \(\sum n_b = 0\): dinámico en partes iguales o 100 % a tramo igual (documentar elección en código).
- [ ] `GET /api/pools/{id}/honorarios/preview?period_start=&period_end=`.
- [ ] `GET /api/liquidations/{id}/honorarios` — si liquidación abierta, preview; si cerrada, leer snapshot (010).
- [ ] Rider con `cash_settlement_blocked`: incluir en preview con flag; horas = 0 o bloqueado según `dinero-liquidacion.md`.
- [ ] Tests: casos B1, B2, B10, B13 de `honorario.md` §11.

## Criterios de aceptación

1. Preview semanal con 2 comercios, α=0.5, horas conocidas → suma comercios = costo_total.
2. Comercio sin pedidos paga equal_share, dynamic 0.
3. Rider con turnos y 0 entregas → H_r > 0.
4. `mvn test` verde.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Honorario*'
```

## Fuera de alcance

- Persistir snapshot en close (010).
- Penalizaciones (012).

## Commit sugerido

```text
feat(spec-009): HonorarioService y preview por período
```
