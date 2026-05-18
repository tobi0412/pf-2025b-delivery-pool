# Excepciones e incidencias en pedidos

Reglas cuando el repartidor **no puede completar** un pedido asignado. Complementa `pool-operativa.md`.

---

## 1. Principios

- En pool cooperativo **no** hay “rechazar pedido” como acción válida.
- Una **incidencia** documentada puede **liberar al rider sin penalización** de honorario.
- La **cancelación** del pedido (`CANCELLED`) se hace **vía incidencia** (no botón genérico de cancelar en mobile rider).

---

## 2. Tipos de incidencia (ejemplos)

| Código | Situación | Efecto típico |
|--------|-----------|----------------|
| `CLIENT_ABSENT` | Cliente no atiende | Cancelar pedido; rider libre |
| `WRONG_ADDRESS` | Dirección incorrecta / inaccesible | Cancelar o devolver a `PENDING` con geo corregida (admin) |
| `MERCHANT_CLOSED` | Comercio cerrado | Cancelar; no penalizar rider |
| `ORDER_DAMAGED` | Producto dañado | Cancelar; admin define reintento |
| `RIDER_EMERGENCY` | Fuerza mayor | Reassign + sin penalización |

Catálogo extensible; cada incidencia genera `OrderIncident` (entidad futura) con `order_id`, `rider_id`, `code`, `notes`, `created_at`, `resolved_by`.

---

## 3. Flujo

```
Rider con pedido ASSIGNED / IN_TRAVEL
        │
        ▼
POST /api/orders/{id}/incidents  (app)
        │
        ├─► Validar: rider es el asignado, pool activo
        ├─► Sin penalización automática (§6 honorario)
        ├─► Pedido → CANCELLED (o PENDING si admin reencola)
        └─► Opcional: PoolAutoAssignmentService → otro rider elegible
```

- **Reassign automático** tras incidencia: misma política que `ASSIGNED_STALE` (`honorario.md` §5.11).
- Rider original: **no** pierde horas del slot por incidencia legítima.

---

## 4. Quién puede cancelar

| Rol | `CANCELLED` |
|-----|-------------|
| Rider (pool) | Solo mediante **incidencia** aprobada o auto-validada |
| Comercio / admin pool | Sí, con motivo |
| Sistema | SLA / timeout (futuro, mínimo) |

Hoy `OrderService` impide cancelación directa por rider → alinear con endpoint de incidencia.

---

## 5. Efectivo e incidencias

- Si el pedido no se entregó → **no** `CASH_COLLECTED` por ese pedido.
- Si ya se cobró y hay devolución → ajuste manual / `CASH_ADJUSTMENT` (admin).

---

## 6. Penalizaciones

Incidencia **confirmada y válida** → **no** `ORDER_ABANDONED` ni `ORDER_NON_COMPLIANCE`.

Incidencia **abusiva** (patrón detectado) → admin puede aplicar `INCIDENT_CONFIRMED` con monto (`honorario.md` §6.1).

---

## 7. Referencias

- `pool-operativa.md` — sin rechazo.
- `honorario.md` — §5.11 reassign.
- `notificaciones.md` — aviso a admin en incidencia grave.
