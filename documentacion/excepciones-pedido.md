# Excepciones e incidencias en pedidos

Reglas cuando el repartidor **no puede completar** un pedido asignado. Complementa `pool-operativa.md`.

---

## 1. Principios

- En pool cooperativo **no** hay “rechazar pedido” como acción válida.
- Una **incidencia** documentada aplica un **outcome** según código y fase (`pickedUpDate`).
- Si la comida ya salió del local → **devolución al comercio** (`RETURNING`), salvo ventanas de corrección (`WRONG_ADDRESS`, `ORDER_DAMAGED` en pickup).
- Penalización **no** automática; admin puede aplicarla en casos excepcionales vía `POST /api/pools/{poolId}/incidents/{id}/resolve`.

---

## 2. Tipos de incidencia

| Código | Cuándo | Antes del retiro | Después del retiro |
|--------|--------|------------------|---------------------|
| `CLIENT_ABSENT` | Solo en destino (espera 3 min en app) | No aplica | `RETURNING` → comercio confirma → `CANCELLED` |
| `WRONG_ADDRESS` | Dirección errónea | `AWAITING_ADDRESS_FIX` 5 min → cancel si vence | Ventana 5 min → corrige y sigue `IN_TRAVEL`, o vence → `RETURNING` |
| `MERCHANT_CLOSED` | Local cerrado | `CANCELLED` inmediato | Rechazado (400) |
| `ORDER_DAMAGED` | Producto dañado | `AWAITING_MERCHANT_REMEDIATION` 10 min | `RETURNING` |
| `RIDER_EMERGENCY` | Fuerza mayor | `READY` + reassign | `RETURNING` → `confirm-return` default `REQUEUE_PRIORITY` |

---

## 3. Endpoints

| Método | Ruta | Rol | Efecto |
|--------|------|-----|--------|
| POST | `/api/orders/{id}/incidents` | Rider asignado / admin | Aplica outcome según política |
| PATCH | `/api/orders/{id}/destination` | Comercio / admin | Solo `AWAITING_ADDRESS_FIX` en plazo |
| POST | `/api/orders/{id}/confirm-remediation` | Comercio / admin | `AWAITING_MERCHANT_REMEDIATION` → `ASSIGNED` |
| POST | `/api/orders/{id}/confirm-return` | Comercio / admin | Cierra `RETURNING` (`CANCEL` / `REQUEUE` / `REQUEUE_PRIORITY`) |
| POST | `/api/orders/{id}/mark-at-merchant` | Rider | Marca llegada al local (informativo) |
| POST | `/api/pools/{poolId}/incidents/{id}/resolve` | Admin pool | Penalización opcional + cierre |

---

## 4. Devolución flexible

El rider en `RETURNING` puede terminar otras entregas y devolver **cuando pase por el comercio**. El pedido permanece asignado hasta `confirm-return`.

---

## 5. Efectivo e incidencias

- Sin entrega → no `CASH_COLLECTED`.
- Devolución confirmada con `CANCEL` → pedido cerrado sin cobro.

---

## 6. Notificaciones

- Incidencia reportada → email comercio + admin.
- `RETURNING` → email comercio “esperando devolución”.
- Dirección corregida → push rider con nueva dirección.
- Devolución confirmada → email comercio + push rider.

---

## 7. Referencias

- `pool-operativa.md` — sin rechazo.
- `honorario.md` — §5.11 reassign; §6.1 penalización manual.
- `specs/006-incidencias-y-cancelacion.md` — criterios E2E.
