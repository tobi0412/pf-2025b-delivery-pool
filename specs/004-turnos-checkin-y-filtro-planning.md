# Spec 004 — Check-in de turno y filtro en planning

**Estado:** implementado  
**Docs:** [`turnos-planificacion.md`](../documentacion/turnos-planificacion.md), [`optimizador.md`](../documentacion/optimizador.md), [`pool-operativa.md`](../documentacion/pool-operativa.md)

## Objetivo

Solo riders con **booking vigente** y **check-in activo** reciben asignaciones. Cumple el núcleo operativo del pool cooperativo.

## Prerrequisitos

- Spec 003.

## Entregables

### Backend

- [x] `POST /api/shift-reservations/{id}/check-in` — valida ventana (ej. desde 15 min antes de `start`), opcional geocerca pool.
- [x] `POST /api/shift-reservations/{id}/check-out` — cierra presencia.
- [x] Job o lógica al inicio de slot: sin check-in tras gracia → `NO_SHOW` en booking.
- [x] `RiderAssignmentEligibilityService` — candidatos con reserva + check-in activo en slot actual.
- [x] `PoolAutoAssignmentService` usa candidatos elegibles (no todos los riders del pool).
- [x] `GET /api/riders/on-shift` — riders con check-in activo ahora.
- [x] Tests integración: rider con booking sin check-in **no** recibe assign; con check-in sí.

### Mobile

- [x] Botón check-in / check-out en reserva del día (`MisTurnosScreen`).
- [x] Logout → check-out del turno activo si existe.

## Criterios de aceptación

1. Rider sin booking en franja actual → no aparece en corrida planning.
2. Rider con booking + check-in activo → puede recibir pedido.
3. Spec 001 + flujo E2E: pedido creado → assign a rider en turno.
4. No existe pausa manual (`available`); solo check-out termina la elegibilidad.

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
