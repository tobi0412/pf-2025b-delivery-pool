# Spec 007 — Reassign de pedidos abandonados (N4)

**Estado:** pendiente  
**Docs:** [`pool-operativa.md`](../documentacion/pool-operativa.md), [`honorario.md`](../documentacion/honorario.md) §5.11

## Objetivo

Si un pedido queda `ASSIGNED` sin avanzar a `IN_TRAVEL` tras umbral, **desasignar** y volver a encolar para auto-assign a otro rider elegible.

## Prerrequisitos

- Spec 004, 006.

## Entregables

### Backend

- [ ] `app.shifts.assigned-stale-minutes` (default 20) — ya puede existir; usar en job.
- [ ] Scheduler `@Scheduled` o extensión de `PoolPlanningBackupScheduler`: buscar `ASSIGNED` stale por pool.
- [ ] Acción: `rider_id=null`, `status=PENDING`, log `reassign_reason=ASSIGNED_STALE`.
- [ ] Disparar `PoolPlanningTriggerEvent` para el pool.
- [ ] `POST /api/orders/{id}/reassign` — admin pool fuerza mismo flujo.
- [ ] Opcional: registrar evento para penalización futura (012), no en este spec.

### Web

- [ ] Admin: botón “Reasignar” en pedido atascado (soporte).

## Criterios de aceptación

1. Pedido `ASSIGNED` 25 min sin cambio → vuelve `PENDING` → otro rider en turno lo recibe.
2. No rompe pedidos que avanzan normalmente a `IN_TRAVEL`.
3. Test integración con reloj controlado o `@MockBean` time.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Reassign*','*Stale*'
```

## Fuera de alcance

- Penalización económica al rider original (012).

## Commit sugerido

```text
feat(spec-007): reassign automático por ASSIGNED stale
```
