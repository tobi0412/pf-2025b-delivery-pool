# Spec 002 — Catálogo de slots de turno (`PoolShiftSlot`)

**Estado:** pendiente  
**Docs:** [`turnos-planificacion.md`](../documentacion/turnos-planificacion.md), [`gobierno-pool.md`](../documentacion/gobierno-pool.md)

## Objetivo

Persistir la **grilla de franjas** del pool (horario + cupo de motos). Sin bookings aún: la app sigue asignando por `available` como hoy.

## Prerrequisitos

- Spec 001 recomendado (no obligatorio).

## Entregables

### Backend

- [ ] Entidad `PoolShiftSlot`: `pool_id`, `day_of_week` (o `local_date` para excepciones), `start_time`, `end_time`, `label`, `max_motorcycles`, `active`.
- [ ] DAO + migración JPA / `ddl-auto`.
- [ ] `GET /api/pools/{id}/shift-slots` — listar plantilla (admin pool + comercios del pool lectura).
- [ ] `POST /api/pools/{id}/shift-slots` — crear (solo admin pool).
- [ ] `PATCH /api/shift-slots/{id}` — editar / desactivar.
- [ ] Autorización vía `PoolAuthorization`.

### Web (mínimo)

- [ ] Pantalla o sección en admin pool: listar y crear slots (form simple).

### Config

- [ ] `app.shifts.default-slot-duration-minutes` (default 120) solo documentado en properties.

## Criterios de aceptación

1. Admin crea slot “Lun 12:00–14:00, cupo 2” → persiste y lista.
2. Auto-assign **sin** filtro de slot sigue funcionando (flag `POOL_ENFORCE_SHIFT_ON_ASSIGN=false` por defecto en este spec).
3. Tests: CRUD slot + auth negativo.

## Verificación

```bash
cd api && mvn -q test -Dtest='*ShiftSlot*'
```

## Fuera de alcance

- `RiderShiftBooking` (spec 003).
- Check-in (spec 004).

## Commit sugerido

```text
feat(spec-002): PoolShiftSlot CRUD y API de grilla
```
