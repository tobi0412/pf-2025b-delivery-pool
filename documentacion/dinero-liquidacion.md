# Dinero, efectivo y liquidación

Cómo se relacionan **efectivo del cliente**, **honorarios** y **liquidación**. Complementa `honorario.md` y REQ 5–6 del informe.

---

## 1. Tres flujos separados (no mezclar)

| Flujo | Qué es | Registro |
|-------|--------|----------|
| **Cliente → rider** | Pago del pedido en efectivo (si aplica) | `Order.amount`, `CASH_COLLECTED` |
| **Rider → comercio** | Rendición de efectivo bilateral (spec 020) | `CASH_SETTLED` + `PENDING` → confirmación → `CONFIRMED` |
| **Pool → rider** | Honorario por horas trabajadas | Cálculo en cierre de liquidación |

El **honorario no es** el `Order.amount`.

---

## 2. Liquidación = cierre del período (honorario + efectivo)

Para el equipo, la **pantalla / informe de liquidación** es el lugar donde el comercio ve:

- Su parte del **costo del pool** (`equal_share` + `dynamic_share` — `honorario.md` §4).
- Resumen de **efectivo** cobrado/rendido en el período (ya parcial en `LiquidationSummaryDTO`).
- **Honorarios** de riders (horas × tarifa, neto tras ajustes).

El informe académico (REQ 6–7) define **liquidaciones** y **distribución de costos**; el **canal de pago físico** al rider (transferencia, efectivo del administrador del pool, etc.) puede quedar como proceso operativo **fuera del MVP** del software, siempre que el sistema **calcule y registre** montos al `close`.

**Disparador:** `POST /api/liquidations/{id}/close` → calcula snapshot idempotente (`honorario.md` §8.4).

---

## 3. Período y horas

| Tema | Decisión |
|------|----------|
| Base del pago al rider | **Por hora trabajada** en slots cumplidos |
| Calendario de liquidación | **Semanal** (calendario fijo; ej. lun–dom o según acuerdo del pool) |
| Slot que cruza medianoche | Facturar horas **dentro del slot**; el período de liquidación corta por **fecha de fin del slot** o por **día calendario del check-in** — elegir una regla en implementación y documentar en snapshot. Recomendado: atribuir horas al **día del `checked_in_at`** para simplificar semana. |

---

## 4. Reparto entre comercios

- **Costo logístico (flota):** tramo α igualitario + tramo dinámico por \(n_b\) (`DELIVERED`).
- **Costo operativo de plataforma:** cálculo automático por uso (pedidos, entregas, planificación, infra prorrateada); **reparto igualitario** entre comercios activos (`platform_fee` en snapshot).
- Sin fee extractivo: el monto mensual cubre costos reales de operación, no comisión sobre ventas.

### Comercio entra o sale a mitad de semana

- **Regla:** mientras esté **activo en el pool** en esa semana, participa del **tramo igualitario α** y del **dinámico** como el resto (mismo divisor de comercios activos en el período, con prorrateo opcional por días si se implementa).
- La semana en que **ingresa** o **sale** no tiene régimen especial distinto: paga/recibe según días activos y entregas de ese período de liquidación.

---

## 5. `cash_settlement_blocked`

| Efecto | ¿Aplica? |
|--------|----------|
| Bloquear **nuevas asignaciones** | **Sí** (ya en `OrderService`) |
| Bloquear **pago de horas** / inclusión en liquidación favorable | **Sí** — no se liquida honorario pendiente hasta regularizar efectivo |

---

## 6. Compensación por faltante de efectivo

- El faltante de rendición se **descuenta del honorario neto** del rider en la liquidación (no deuda contable separada en MVP).
- Una sola vez por hecho: `CASH_SHORTAGE` **o** línea en \(C_r^{\text{efectivo}}\), no ambos (`honorario.md` §6.1).

---

## 6bis. Balance inter-comercio (spec 021)

Cuando la moto cobra pedidos del Comercio A pero rinde en Comercio B, al cierre de liquidación cada comercio ve:

- **Cobrado por mis pedidos** (`cash_origin`) — efectivo que salió de pedidos propios.
- **Recibido en mi local** (`cash_destination`) — rendiciones **confirmadas** en mi caja.
- **Balance neto** — positivo = transferir al admin; negativo = admin te compensa.

Diseño completo: [`antifraude-efectivo-bilateral.md`](./antifraude-efectivo-bilateral.md). Implementación: spec **021** — snapshot `cash_balance_snapshot` al cerrar; endpoints `/api/liquidations/{id}/cash-balances` (miembro) y `/cash-balances/matrix` (admin). Los pagos reales entre comercios y admin siguen siendo **fuera del sistema** (CBU spec 017).

---

## 7. Ajustes post-cierre

**No hay** flujo de “reclamo” ni reapertura en MVP: liquidación `CLOSED` = snapshot **inmutable**. Ajustes posteriores → período siguiente o acción manual admin con auditoría (fuera de alcance inicial).

---

## 8. Tarifa única de vehículo

Todos los tipos de vehículo en la flota del pool usan la **misma tarifa horaria** (`pool.hourly_rate` o nombre unificado). No hay régimen distinto bici/auto/moto en el reparto.

---

## 9. Referencias

- `honorario.md` — fórmulas y casos borde.
- `excepciones-pedido.md` — incidencias sin penalización económica automática.
- `gobierno-pool.md` — quién cierra liquidación.
