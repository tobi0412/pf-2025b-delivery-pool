# Turnos y planificación

Integración entre suscripciones semanales, presencia operativa, asignación
automática y honorarios.

---

## 1. Modelo semanal

| Entidad | Rol |
|---------|-----|
| `PoolShiftSlot` | Franja semanal ofrecida por el pool, por ejemplo martes 20:00-02:00, con cupo |
| `ShiftReservation` | Suscripción recurrente activa de una moto a una franja |
| `ShiftReservationEvent` | Historial append-only de cada ocurrencia y sus instantes reales |
| `PoolShiftSlotException` | Cancelación o cambio puntual de una ocurrencia, con 48 h de anticipación |

La moto elige uno o más slots semanales. No elige fechas calendario. El backend
expone `service_date` como próxima ocurrencia calculada o como snapshot histórico.

Un turno nocturno pertenece al día de inicio: martes 20:00-02:00 se muestra,
reserva y controla como martes aunque termine el miércoles.

---

## 2. Horario operativo

Todos los pools usan `America/Argentina/Buenos_Aires`, configurado globalmente
con `OPERATIONAL_TIMEZONE`. Las reglas de día operativo, recurrencia y ventanas
se evalúan en esa zona. Los instantes de auditoría se guardan en UTC.

---

## 3. Filtro de candidatos

Planning y auto-assign solo consideran riders con:

```text
suscripción vigente en el slot actual
  AND checked_in_at IS NOT NULL
  AND checked_out_at IS NULL
  AND active = true
  AND mismo pool
  AND NOT cash_settlement_blocked
```

No se asignan pedidos fuera de turno. Si un rider llega al fin programado con
pedidos activos, continúa hasta cerrarlos; ese tiempo extra se paga.

---

## 4. Check-in, cobertura y pérdida de cupo

| Situación | Resultado |
|-----------|-----------|
| Check-in manual | Desde 15 min antes, con ubicación fresca y dentro del geofence |
| No-show luego de 10 min | Pierde toda la suscripción y se penaliza 50% del honorario programado |
| Cobertura durante un hueco activo | La nueva moto toma la suscripción recurrente y entra con auto check-in sin geofence |
| Cobertura con menos de 30 min restantes | La suscripción empieza la semana siguiente |
| Check-out anticipado | Pierde la suscripción, cobra presencia real y recibe penalización |
| Check-out anticipado con pedidos | Se rechaza hasta cerrar los pedidos |
| Fin programado sin pedidos | Checkout automático |
| Fin programado con pedidos | Continúa hasta cerrarlos; penalización y pago de tiempo real |

Los slots normales pueden tomarse en cualquier momento. Las cancelaciones o
modificaciones puntuales de una única fecha y los slots extra requieren 48 h.

---

## 5. Honorarios

Se pagan horas y fracciones efectivamente trabajadas entre check-in y check-out,
incluido overtime. Estar checked-in sin pedidos también cuenta. Incumplimientos
como no-show, cancelación tardía, checkout anticipado o pedidos abandonados
generan ajustes monetarios separados.

---

## 6. Referencias

- `honorario.md` - liquidación.
- `optimizador.md` - batch y refill.
- `pool-operativa.md` - elegibilidad y asignación.
- `notificaciones.md` - avisos operativos.
