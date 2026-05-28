# Spec 003 — Reservas de turno y join de rider al pool

**Estado:** superseded parcialmente por [018-shift-reservations-vs-history.md](./018-shift-reservations-vs-history.md)  
**Docs:** [`turnos-planificacion.md`](../documentacion/turnos-planificacion.md), [`auth-roles.md`](../documentacion/auth-roles.md), [`gobierno-pool.md`](../documentacion/gobierno-pool.md)

## Objetivo

Las motos **reservan slots** al unirse al pool; cupo respetado; cancelación con antelación. Comercios siguen con join actual.

## Prerrequisitos

- Spec 002.

## Entregables

### Backend

- [ ] Entidad `RiderShiftBooking`: `rider_id`, `slot_id`, `service_date`, `status` (`BOOKED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`), timestamps check-in/out opcionales.
- [ ] Al reservar: `count(BOOKED) < slot.max_motorcycles` para `(slot, date)` → si no, `409 SLOT_FULL`.
- [ ] `GET /api/pools/{id}/shift-slots/availability?from=&to=` — slots con cupo libre.
- [ ] `POST /api/pools/{id}/shift-bookings` — rider autenticado o admin en nombre del rider.
- [ ] `DELETE /api/shift-bookings/{id}` — cancelar si `now < start - SHIFT_CANCEL_NOTICE_HOURS` (default 24h).
- [ ] Cancelación tardía: permitir con flag `SHIFT_LATE_CANCEL` registrado (penalización en spec 012).
- [ ] Invitación pool para **rider**: mismo mecanismo `pool_invitations` con rol/tipo `RIDER`.
- [ ] `POST /api/riders/me/join-pool` — body: `invitation_token` + `booking_requests[]` (slot_id + date).
- [ ] Vincular rider a `pool_id` tras join.

### Mobile

- [ ] Flujo join: tras invitación, pantalla grilla de slots → selección múltiple → confirmar.
- [ ] Pantalla “Mis turnos” (bookings próximos).

### Web

- [ ] Admin: ver bookings por pool / rider.

## Criterios de aceptación

1. Dos riders reservan mismo slot/fecha hasta cupo; tercero → 409.
2. Rider cancela con 48h de antelación → cupo liberado.
3. Rider en pool sin booking sigue existiendo; assign aún **sin** enforce (hasta spec 004).
4. Tests integración: cupo, cancelación, join rider.

## Verificación

```bash
cd api && mvn -q test -Dtest='*ShiftBooking*','*JoinPool*'
```

## Fuera de alcance

- Check-in / filtro planning (004).
- Penalización monetaria no-show (012).

## Commit sugerido

```text
feat(spec-003): RiderShiftBooking, join rider con slots y cupos
```
