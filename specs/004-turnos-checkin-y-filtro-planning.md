# Spec 004 — Check-in de turno y filtro en planning

**Estado:** pendiente  
**Docs:** [`turnos-planificacion.md`](../documentacion/turnos-planificacion.md), [`optimizador.md`](../documentacion/optimizador.md), [`pool-operativa.md`](../documentacion/pool-operativa.md)

## Objetivo

Solo riders con **booking vigente**, **check-in** y **`available`** reciben asignaciones. Cumple el núcleo operativo del pool cooperativo.

## Prerrequisitos

- Spec 003.

## Entregables

### Backend

- [ ] `POST /api/shift-bookings/{id}/check-in` — valida ventana (ej. desde 15 min antes de `start`), opcional geocerca pool.
- [ ] `POST /api/shift-bookings/{id}/check-out` — cierra presencia.
- [ ] Job o lógica al inicio de slot: sin check-in tras gracia → `NO_SHOW` en booking.
- [ ] `app.shifts.enforce-shift-on-assign=true` (default **true** en prod, false en test si hace falta).
- [ ] `RiderJpaDao.findEligibleForAssignment(poolId, now)` — intersecta available + booking activo en slot actual.
- [ ] `PoolAutoAssignmentService` usa candidatos elegibles (no todos los `available`).
- [ ] Tests integración: rider con booking sin check-in **no** recibe assign; con check-in sí.

### Mobile

- [ ] Botón “Iniciar turno” / check-in en booking del día.
- [ ] Check-out al finalizar slot (o automático al fin planificado).

## Criterios de aceptación

1. Rider `available` sin booking en franja actual → no aparece en corrida planning.
2. Rider con booking + check-in + available → puede recibir pedido.
3. Spec 001 + flujo E2E: pedido creado → assign a rider en turno.
4. Con `enforce-shift-on-assign=false`, comportamiento legacy recuperable en dev.

## Verificación

```bash
cd api && mvn -q test -Dtest='PoolAutoAssignment*','*Shift*'
```

## Fuera de alcance

- ETA fin de slot (013).
- Horas facturables / honorarios (008–010).

## Commit sugerido

```text
feat(spec-004): check-in de slot y filtro de candidatos en auto-assign
```
