# Pedidos, `estimated_ready_time` y capacidad

Ventanas de preparación y política de **múltiples pedidos activos** (refill).

---

## 1. `estimated_ready_time` (no es SLA al cliente)

| Concepto | Significado |
|----------|-------------|
| **Qué es** | El **local** indica: “el pedido estará listo para retiro aproximadamente a esta hora”. |
| **Qué no es** | Compromiso legal de entrega al cliente final ni SLA estricto del pool. |

Uso en sistema:

- Ordenar / priorizar batch (pedido no listo → menor prioridad o excluido hasta ventana).
- Input opcional al Route Planner como `pickup.time_windows` (relativo al día).
- **No** usar penalización agresiva `SLA_DELIVERY_LATE` en MVP salvo acuerdo explícito futuro.

Parámetro opcional: `ASSIGN_REQUIRE_READY_WINDOW` — no asignar hasta X min antes de `estimated_ready_time`.

---

## 2. Capacidad: refill conservador (complejo)

**Decisión:** **no** limitarse a `MAX_ACTIVE = 1`. Implementar refill con reglas de `optimizador.md` §6.8:

- Inventario `ASSIGNED` / `IN_TRAVEL` congelado.
- Nuevo `PENDING` solo si desvío incremental &lt; umbrales.
- Anti-inanición de entregas viejas.
- Revalidar efectivo y geocerca en cada refill.

Config principal: `app.planning.max-active-orders-per-rider` (ej. 2) + gates `ASSIGN_INSERT_*`, `REFILL_MAX_CHAIN`, etc.

---

## 3. Cancelación

- Rider: solo vía **incidencia** (`excepciones-pedido.md`).
- Comercio / admin pool: cancelación directa con motivo.

---

## 4. Referencias

- `optimizador.md` §6.8, §6.9.
- `pool-operativa.md`.
- `honorario.md` — sin plus por pedido al rider.
