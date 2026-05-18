# Realtime — Supabase

Arquitectura de eventos en tiempo real. **STOMP queda deprecado.**

---

## 1. Decisiones

| Tema | Decisión |
|------|----------|
| STOMP / SockJS | **Deprecar** y remover de web/mobile cuando Supabase Realtime esté estable |
| Escrituras | **Solo backend** (API REST) |
| Realtime | **Solo lectura** — clientes reflejan cambios persistidos en PostgreSQL |

Flujo:

```
Cliente → POST/PATCH API → PostgreSQL → Supabase Realtime → Clientes suscriptos
```

---

## 2. Tablas / canales a publicar

Suscripciones filtradas por `pool_id` (y rol):

| Recurso | Eventos | Consumidores |
|---------|---------|--------------|
| `orders` | INSERT, UPDATE (status, rider_id) | Web dashboard, mobile rider |
| `riders` | UPDATE (available, lat/lng, pool) | Web mapa, planning trigger |
| `businesses` | UPDATE (pool, activo) | Web admin |
| `pool_shift_slots` | INSERT, UPDATE | Web admin, mobile grilla |
| `rider_shift_bookings` | INSERT, UPDATE, DELETE | Web, mobile turnos |
| `liquidations` | UPDATE (status CLOSED) | Web costos |

Opcional MVP+:

| Recurso | Eventos |
|---------|---------|
| `order_incidents` | INSERT |
| `rider_compliance_events` | INSERT (no-show) |

**No publicar** decisiones internas del optimizador (logs van a servidor); sí el **resultado**: pedido `ASSIGNED`.

---

## 3. Ubicación del rider

- Mobile envía `PATCH` ubicación al backend (cada N segundos en turno).
- Backend persiste → Realtime `riders` UPDATE.
- Planning usa `location_updated_at` fresco (`turnos-planificacion.md`).

---

## 4. Migración desde STOMP

1. Paridad: mismo refresh de lista de pedidos en web/mobile.
2. Feature flag `USE_SUPABASE_REALTIME=true`.
3. Eliminar `WebSocketConfig`, clientes STOMP, `/topic/pedidos`.

---

## 5. Referencias

- `TASK.md` fase 3 (actualizar rutas a esta carpeta).
- `auth-roles.md` — RLS.
- `notificaciones.md` — push complementa Realtime (app cerrada).
