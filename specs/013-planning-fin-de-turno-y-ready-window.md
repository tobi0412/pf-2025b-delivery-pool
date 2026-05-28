# Spec 013 — Planning: fin de turno y ventana “listo en local”

**Estado:** pendiente  
**Docs:** [`turnos-planificacion.md`](../documentacion/turnos-planificacion.md) §4, [`pedidos-y-ventanas.md`](../documentacion/pedidos-y-ventanas.md), [`optimizador.md`](../documentacion/optimizador.md)

## Objetivo

Refinar planning sin romper flujo base: (1) no asignar si ETA nominal pasa el fin del slot; (2) respetar `estimated_ready_time` como “pedido listo en comercio” cuando flag activo.

## Prerrequisitos

- Spec 004, 005.

## Entregables

### Backend

- [ ] `app.shifts.end-slack-minutes` (ej. 15) — gate en `RefillGateEvaluator` o post-processor.
- [ ] Rechazar assign/refill si `ETA_fin > slot.end + slack`.
- [ ] `app.planning.assign-require-ready-window` — documentar default; si `true`, no assign hasta ventana de `estimated_ready_time`.
- [ ] Logs de rechazo: `shift_end_exceeded`, `not_ready_yet`.
- [ ] Tests unitarios en `RefillGateEvaluator` / integración planning.

## Criterios de aceptación

1. Pedido con ruta que excede fin de slot → queda `PENDING` para otra corrida/rider.
2. Con `assign-require-ready-window=true`, pedido con ready en +2h no entra al batch.
3. Spec 004 E2E sigue pasando en escenario nominal corto.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Refill*','*Planning*'
```

## Fuera de alcance

- SLA penalización al rider (no producto).
- UI métricas planning (opcional futuro).

## Commit sugerido

```text
feat(spec-013): gates de fin de slot y estimated_ready en planning
```
