# Turnos y planificación

Integración entre **slots de trabajo**, **asignación automática** y **optimizador**. Complementa `honorario.md` §5 y `optimizador.md`.

---

## 1. Modelo

| Entidad | Rol |
|---------|-----|
| `PoolShiftSlot` | Franja ofrecida por el pool (ej. mar 12:00–14:00) + `max_motorcycles` |
| `ShiftReservation` | Reserva **activa** de una moto por instancia de slot (sin `status`; se borra al cerrar) |
| `ShiftReservationEvent` | Historial append-only (`BOOKED`, `CANCELLED`, `NO_SHOW`, `COMPLETED`, …) |
| check-in activo | Presencia operativa el día del slot (`checked_in_at` + sin `checked_out_at` en slot vigente) |

Al **entrar al pool**, la moto **elige** en qué slots va a trabajar (grilla con cupo libre). Cambios → antelación (`SHIFT_CANCEL_NOTICE_HOURS`).

---

## 2. Filtro de candidatos (obligatorio)

La planificación y el auto-assign **solo** consideran riders que:

```
booking ACTIVO en slot actual (fila en shift_reservations)
  AND checked_in_at NOT NULL
  AND checked_out_at IS NULL
  AND active = true
  AND mismo pool
  AND NOT cash_settlement_blocked
```

**No** se asigna a motos fuera de turno aunque estén activos en otro horario.

El DTO expone `on_shift: boolean` (calculado) para mapa/web.

---

## 3. Planificación por pool

- Cada corrida de planning es **por `pool_id`**.
- No hay planificación global 8–21: solo importa si **ahora** cae dentro de un slot reservado y cumplido.
- Pools sin riders elegibles o sin `PENDING` → no-op barato.

Disparadores (ver `optimizador.md` §6.3): eventos de pedido/rider + scheduler backup.

---

## 4. Límite de fin de slot (mejora)

**Objetivo:** no asignar pedidos cuyo tiempo estimado de pickup + entrega **prolongue materialmente** el trabajo más allá del `slot.end`.

**MVP:** filtro duro de §2.  
**Fase 2:** al evaluar refill o asignación:

\[
\text{ETA\_fin} \leq \text{slot.end} + \text{SHIFT_END_SLACK_MINUTES}
\]

Si no cumple → el pedido queda para otro rider en slot o para otra corrida / otro slot.

Métrica barata: haversine + tiempo de servicio; opcional routing (Geoapify) en refill.

---

## 5. Cupo operativo vs cupo de slot

| Concepto | Significado |
|----------|-------------|
| `max_motorcycles` | Cuántas motos **pueden reservar** ese slot |
| `MAX_ACTIVE_ORDERS_PER_RIDER` | Cuántos pedidos activos puede llevar **a la vez** un rider que ya está trabajando |

Son independientes: 2 motos en slot pueden tener cada una hasta N pedidos activos (refill conservador — `optimizador.md` §6.8).

---

## 6. Check-in / no-show

| Evento | Efecto asignación | Efecto honorario |
|--------|-------------------|------------------|
| Check-in OK (sin check-out) | Elegible | Horas del slot (`honorario.md` §3) |
| No-show | No elegible | 0 h + penalización opcional |
| Check-out en slot | No elegible | Prorrateo según presencia |

Ver matriz N1–N7 en `honorario.md` §5.11.

---

## 7. Referencias

- `pool-operativa.md` — no self-assign, no manual.
- `optimizador.md` — batch, refill complejo.
- `notificaciones.md` — aviso de slot y asignación.
