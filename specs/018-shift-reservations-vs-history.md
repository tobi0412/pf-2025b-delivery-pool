# Spec 018 - Suscripciones semanales e historial de turnos

**Estado:** vigente  
**Supersede:** [003-turnos-reservas-y-join-rider.md](./003-turnos-reservas-y-join-rider.md)

---

## Decisión de negocio

Una moto reserva una franja semanal recurrente, por ejemplo martes 20:00-02:00. La
suscripción ocupa ese cupo todos los martes hasta que se cancela o se pierde por
incumplimiento. Si la franja cruza medianoche, sigue perteneciendo al día en que
empieza: martes 20:00-02:00 es un turno del martes.

`service_date` ya no es una fecha que el rider elige. Es la ocurrencia calculada
por el backend para operación e historial.

---

## Modelo

```text
pool_shift_slots                 catalogo semanal o cobertura puntual
        |
shift_reservations               suscripciones recurrentes activas
        |
shift_reservation_events         historial append-only por ocurrencia
        |
pool_shift_slot_exceptions       cancelaciones o cambios puntuales
```

### Reglas principales

- El join y la reserva normal aceptan `slot_id`; no reciben una fecha elegida por
  el rider.
- Un `NO_SHOW` luego de la gracia elimina toda la suscripción recurrente y aplica
  penalización del 50% del honorario programado.
- Un hueco durante un turno puede ser tomado por otra moto: queda suscripta de
  manera recurrente y entra con auto check-in sin geofence.
- Si quedan menos de 30 minutos de la ocurrencia actual, la suscripción comienza
  la semana siguiente.
- Check-in manual: desde 15 minutos antes, con coordenadas frescas y geofence.
- Check-out anticipado: pierde la suscripción; si tiene pedidos activos se
  rechaza. Se pagan horas efectivamente trabajadas y se aplica penalización.
- Al finalizar la franja, el checkout es automático si no quedan pedidos. Si hay
  pedidos, continúa hasta cerrarlos y esas horas extra se pagan.
- Excepciones puntuales y slots extra requieren al menos 48 horas de anticipación.

---

## Horario

Todos los pools usan `America/Argentina/Buenos_Aires`, configurado por
`OPERATIONAL_TIMEZONE`. Los instantes de auditoría se persisten con zona UTC; el
día operativo y la grilla semanal se calculan en horario argentino.

---

## Migración

`V013__weekly_shift_subscriptions.sql` descarta las tablas de turnos anteriores y
crea el modelo semanal. No existe migración de compatibilidad desde
`rider_shift_bookings`: el modelo anterior se limpia deliberadamente.
