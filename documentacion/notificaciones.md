# Notificaciones

Avisos fuera de la app abierta para turnos y asignaciones.

---

## 1. Canales (prioridad)

| Canal | Uso | MVP |
|-------|-----|-----|
| **Push (Expo)** | Asignación de pedido, recordatorio check-in, no-show warning | **Preferido** si la integración es viable |
| **Email** | Fallback: invitación pool, resumen de liquidación, incidencia grave | **Sí** |
| SMS | No previsto | No |
| Solo polling/WebSocket | Insuficiente con app cerrada | No como único canal |

---

## 2. Eventos que deben notificar

| Evento | Destinatario | Canal sugerido |
|--------|--------------|----------------|
| Nuevo pedido `ASSIGNED` al rider | Rider | Push |
| 15 min antes del slot sin check-in | Rider | Push + email opcional |
| No-show detectado | Rider + admin pool | Push + email admin |
| Pedido `ASSIGNED_STALE` / reassign | Rider original + nuevo rider | Push |
| Invitación a pool | Comercio / rider | Email (+ link) |
| Liquidación cerrada | Admin + comercios | Email |
| Incidencia grave | Admin pool | Email + push |

---

## 3. Implementación push (Expo)

- Guardar `expo_push_token` en `Rider` (y opcional admin).
- Backend: servicio `NotificationService` tras `assignRider`, jobs de turno.
- No sustituye Realtime; complementa cuando la app está en background.

---

## 4. Referencias

- `turnos-planificacion.md` — check-in.
- `pool-operativa.md` — asignación obligatoria.
- `excepciones-pedido.md` — incidencias.
