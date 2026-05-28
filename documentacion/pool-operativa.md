# Pool operativa — asignación y reglas de producto

Decisiones de producto acordadas. Complementa `optimizador.md`, `turnos-planificacion.md` y `excepciones-pedido.md`.

---

## 1. Principio

La **gracia del producto** es la **asignación automática** por pool: el backend decide qué rider lleva cada pedido. No hay marketplace ni elección manual de pedidos en el flujo cooperativo.

---

## 2. Asignación

| Pregunta | Decisión |
|----------|----------|
| ¿El rider en pool ve cola `PENDING` para “tomar” pedidos? | **Sí puede verla** (transparencia / contexto), pero **no** es el mecanismo de asignación. |
| ¿Los comercios asignan manualmente? | **No.** |
| ¿`POOL_ALLOW_SELF_ASSIGN`? | **No aplica como flujo normal.** La asignación es **siempre automática** (backend / planning). Solo un endpoint de **soporte admin** podría forzar re-intento, nunca el día a día del comercio. |
| ¿Rechazo de pedido por el rider? | **No** en pool cooperativo. Incidencia o escalamiento admin (ver `excepciones-pedido.md`). |

---

## 3. Quién puede asignar (único camino)

```
Pedido PENDING (pool, geo OK, coords OK)
        │
        ▼
PoolAutoAssignmentService / Planning batch
        │
        ▼
assignRider → ASSIGNED
```

- La web **no** debe tener botón “Asignar pedidos” como flujo principal (`optimizador.md` §6.7).
- Mobile: pantalla de pedidos **ya asignados** al rider logueado; sin “Aceptar” sobre `PENDING` en producción pool.

---

## 4. Candidatos a asignación

Un rider recibe pedidos **solo si** cumple **todas** (ver `turnos-planificacion.md`):

1. Pertenece al **mismo pool** que el pedido.
2. `active = true`.
3. `available = true` (conectado / dispuesto a trabajar).
4. **`RiderShiftBooking` vigente** para el slot horario actual (check-in según política).
5. Pasa filtros duros: geocerca, efectivo, `cash_settlement_blocked = false`, cupo `MAX_ACTIVE_ORDERS_PER_RIDER`, etc.

Si la moto no está en turno o no está available → **no se le asigna nada** (no está trabajando).

---

## 5. Cupos de slot vs motos available

- Cada moto **reserva slots** al unirse al pool (o después, con antelación).
- `max_motorcycles` por slot = cupo de reservas, no “motos encendidas a la vez” sin booking.
- Si hay 2 cupos y 5 motos `available` sin booking en ese slot → solo las **2 con reserva** compiten por asignación en esa franja.
- Cambio de turno → **con antelación** para liberar cupo a otra moto (`honorario.md` §5.4).

---

## 6. Planificación

- Siempre **por pool** (cada pool = grupo de comercios + flota).
- Si el rider está **dentro del horario del slot reservado** y cumple §4 → puede recibir pedidos.
- **Mejora deseable (no MVP estricto):** al asignar, estimar que el recorrido **no exceda en exceso** el fin del slot (`turnos-planificacion.md` §4).

---

## 7. Legacy a eliminar / aislar

| Componente | Acción |
|------------|--------|
| `PedidosScreen` — Aceptar `PENDING` | Deshabilitar en build pool / ocultar si rider tiene pool |
| `HomeScreen` — Rechazar | Quitar; no persiste en backend |
| Auto-assign en navegador (web) | Deprecado; solo backend |

---

## 8. Referencias

- `optimizador.md` — batch, refill, fairness.
- `turnos-planificacion.md` — slots y bookings.
- `honorario.md` — §5.10 obligatoriedad, §5.11 no-show.
- `gobierno-pool.md` — admin del pool.
