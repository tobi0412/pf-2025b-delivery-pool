# Spec 018 — Reservas operativas vs historial de turnos

**Estado:** vigente  
**Supersede parcial:** [003-turnos-reservas-y-join-rider.md](./003-turnos-reservas-y-join-rider.md)

---

## Problema

`rider_shift_bookings` mezclaba tres roles en una sola fila:

1. Cupo operativo (ocupación del slot)
2. Sesión de turno (check-in / check-out)
3. Historial terminal (`CANCELLED`, `NO_SHOW`, `COMPLETED`)

El unique `(rider_id, slot_id, service_date)` aplicaba a **todos** los estados, bloqueando nuevas reservas tras cancelaciones.

---

## Modelo objetivo

```
pool_shift_slots (catálogo)
        ↓
shift_reservations (solo activas; sin status)
        ↓ al cerrar turno
shift_reservation_events (append-only)
        ↓ sanciones admin
rider_compliance_events
```

### `shift_reservations`

- Una fila = una moto ocupando cupo **ahora**.
- Sin columna `status`: si existe la fila, la reserva está activa.
- Unique `(rider_id, slot_id, service_date)`.
- Al cancelar / no-show / completar → **DELETE** + evento.

### `shift_reservation_events`

- Solo INSERT.
- `event_type`: `BOOKED`, `CANCELLED`, `LATE_CANCEL`, `CHECK_IN`, `CHECK_OUT`, `NO_SHOW`, `COMPLETED`.
- Fuente de verdad para historial y honorarios (`COMPLETED`).

---

## API

| Operación | Endpoint |
|-----------|----------|
| Disponibilidad | `GET /api/pools/{id}/shift-slots/availability` |
| Reservar | `POST /api/pools/{id}/shift-reservations` |
| Mis turnos activos | `GET /api/riders/me/shift-reservations` |
| Admin listado pool | `GET /api/pools/{id}/shift-reservations` |
| Cancelar | `DELETE /api/shift-reservations/{id}` |
| Check-in/out | `POST /api/shift-reservations/{id}/check-in\|check-out` |
| Join pool | `POST /api/riders/me/join-pool` → `reservation_requests[]` (alias `booking_requests`) |
| Historial rider | `GET /api/riders/me/shift-history?from=&to=` |
| Historial pool admin | `GET /api/pools/{id}/shift-history?from=&to=&rider_id=` |

---

## Migración

Script: `api/src/main/resources/db/migration/V001__split_shift_reservations.sql`  
Runner opcional: `app.shifts.migrate-bookings-to-reservations=true`

Realtime Supabase: publicar `shift_reservations` en lugar de `rider_shift_bookings`.
