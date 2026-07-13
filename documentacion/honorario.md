# Honorarios de repartidores (motos) — DeliveryPool

Documento de diseño para implementación y defensa académica. Complementa `SPEC.md`, `TASK.md` y el informe del proyecto (*Plataforma Inteligente de Optimización de Delivery Cooperativo*, Grupo 04 — ITBA, 2025).

> Para la operación vigente de turnos, recurrencia, horario y penalizaciones,
> prevalece [`turnos-planificacion.md`](./turnos-planificacion.md). Este documento
> conserva propuestas históricas donde se indica explícitamente que son opcionales.

**Base normativa del informe:** el sistema de honorarios se divide en **tarifa base compartida** entre los comercios del pool y **parte variable según el uso** de los repartidores; además, los comercios abonan un **costo fijo mensual** por uso de la plataforma (limitado a cubrir costos operativos del servicio). Ver REQ 6 (liquidaciones), REQ 7 (costos del servicio) y casos de prueba 7.1–7.3 del informe.

**Refinamiento acordado en el equipo** (ver también `guide.md`, `dinero-liquidacion.md`, `pool-operativa.md`):

- La **flota cobra por hora** (`tarifa × horas facturables` en slots cumplidos), **misma tarifa** para todos los tipos de vehículo, **con o sin pedidos** (§3).
- El **monto total** que los comercios pagan por la flota en el período se reparte en **dos tramos** (§4): p. ej. **50 % en partes iguales** + **50 % proporcional al uso** (MVP: solo cantidad de pedidos \(n_b\)).
- **Sin fee de plataforma** en el reparto.
- Los **turnos son granulares** (bloques con cupo); el rider se **suscribe semanalmente** a slots al unirse; cambios puntuales con antelación (§5).
- Honorario **neto** = horas − penalizaciones + bonos − **compensación por faltante de efectivo** (descuenta del honorario).
- **`cash_settlement_blocked`** bloquea asignaciones **y** pago de horas.
- Liquidación semanal; la **liquidación es la vista de honorario** para comercios + efectivo del período.

---

## 1. Objetivo

Modelar de forma **transparente y auditable**:

1. **Cuánto debe cobrar cada repartidor** (en particular motos de la flota compartida) por su trabajo en un período.
2. **Cuánto debe aportar cada comercio** al costo del pool (tramo α igual + tramo dinámico por uso).
3. Cómo eso se **cierra en una liquidación** semanal junto con efectivo cobrado/rendido (REQ 5–6), sin mezclar el dinero del cliente con el honorario del repartidor.

El backend sigue siendo la **fuente de verdad** del cálculo; la web solo consulta y muestra resultados.

---

## 2. Conceptos

| Concepto | Descripción |
|----------|-------------|
| **Pool** | Cooperativa de comercios que comparten repartidores. |
| **Período de liquidación** | Ventana `[period_start, period_end]` (diaria, semanal o mensual). Reutiliza la entidad `Liquidation` existente. |
| **Honorario del repartidor** | Solo **$ / hora** por turno cumplido (distinto del efectivo del cliente). |
| **Hora facturable** | Duración válida del **bloque de turno** reservado y cumplido (§5). No exige pedidos. |
| **Tarifa horaria moto** | `motorcycle_hourly_rate` del pool (ARS/hora). |
| **Costo total del pool (período)** | \(\sum_r H_r\) (+ fee plataforma si aplica) — lo que los comercios financian en conjunto. |
| **Cuota igualitaria** | Tramo α del costo total (ej. 50 %) ÷ \|comercios activos\|. |
| **Cuota dinámica** | Tramo \((1-\alpha)\) repartido según **uso** del comercio \(b\) (§4.2). |
| **Uso del comercio** | Métrica para el tramo dinámico: p. ej. pedidos `DELIVERED` \(n_b\) en el período. |
| **Slot de turno** | Bloque granular ofrecido por el pool (ej. lun 12:00–14:00) con **cupo máximo** de motos. |
| **Reserva de turno** | Compromiso del rider por un slot (`ShiftReservation`). |
| **Repartidor de flota** | Todos los `VehicleType` con la **misma tarifa horaria** del pool (ver §10). |
| **Penalización** | Descuento al honorario por incumplimiento (§6); distinto de bloqueo operativo (`cash_settlement_blocked`). |
| **Honorario bruto / neto** | Bruto = §3.1; neto = bruto − penalizaciones − compensaciones efectivo + bonificaciones. |

---

## 3. Modelo: honorario del repartidor (solo por hora)

### 3.1 Fórmula

Para repartidores **moto** (`MOTORCYCLE`):

\[
\text{honorario\_bruto}_r = H_r = \text{tarifa\_hora} \times \text{horas\_facturables}_r
\]

\[
\text{honorario\_neto}_r = H_r - P_r + B_r - C_r^{\text{efectivo}}
\]

No hay plus ni comisión por pedido al rider: el pedido solo impacta **cómo los comercios reparten el costo total** del pool (§4), no el monto por hora de la moto.

| Símbolo | Significado |
|---------|-------------|
| \(\text{tarifa\_hora}\) | `pool.motorcycle_hourly_rate` (ARS/h). |
| \(\text{horas\_facturables}_r\) | Suma de horas de **slots reservados y cumplidos** en el período (§5). |
| \(P_r\), \(B_r\), \(C_r^{\text{efectivo}}\) | Penalizaciones, bonos, compensación efectivo (§6). |

**Regla central:** turno cumplido (check-in + presencia válida en el slot) → se pagan **todas las horas del bloque**, aunque **cero pedidos** asignados en ese intervalo.

**Relación con el informe:** el rider cobra por **tiempo de uso** (horas en servicio). El reparto **50/50** (o α configurable) entre comercios materializa “tarifa base igual + variable por uso” del documento académico.

### 3.2 Tarifa horaria y horas facturables

**Tarifa:** `motorcycle_hourly_rate` en `Pool` (ARS por hora). Opcional: override por rider en alta o convenio.

**Horas facturables** (por turno, luego sumadas en el período):

\[
\text{horas\_facturables} = \min(\text{horas\_planificadas},\ \text{horas\_presencia\_válida})
\]

| Concepto | Definición |
|----------|------------|
| **Horas planificadas** | Duración del **slot** reservado (`slot.end − slot.start`, ej. 2 h). |
| **Presencia válida** | Desde `checked_in_at` hasta `checked_out_at`, intersectado con ventana del turno, donde el rider cumple check-in activo y (recomendado) GPS dentro de geocerca del pool al menos **Y %** del tiempo (ej. 70 %). |
| **Sin check-out explícito** | Si hay check-in y el turno “terminó” por hora planificada: cerrar a `planned_end` automáticamente. |
| **No-show** | Sin check-in en gracia → **0 horas** facturables ese slot (§5.11 N1). |

**Redondeo:** facturar en incrementos de **15 min** (0,25 h) o **30 min** hacia arriba (`CEILING`), configurable — documentar en snapshot.

**Vehículos:** bici, auto y moto comparten `pool.hourly_rate` (decisión de producto).

### 3.3 Ejemplo numérico (solo rider)

Tarifa **$8.000 / h**. Juan reservó y cumplió 5 slots de **2 h** (10 h total), **0 pedidos**:

\[
H_{\text{Juan}} = 10 \times 8.000 = 80.000
\]

Ana cumplió los mismos 10 h y además entregó pedidos (eso solo mueve el reparto entre comercios en §4, no el sueldo por hora de Ana).

---

## 4. Modelo: qué paga cada comercio (REQ 7)

Los comercios no pagan “por pedido al rider” ni por hora directamente: financian el **costo total de la flota** en el período y ese total se **reparte** entre ellos.

### 4.1 Costo total del período

\[
\text{costo\_total\_pool} = \sum_{r \in \text{motos}} H_r + \text{fee\_plataforma\_periodo}
\]

`fee_plataforma_periodo` opcional (prorrateo mensual del informe). Lo esencial es \(\sum H_r\): todas las horas facturadas × tarifa.

### 4.2 Reparto α igualitario + (1−α) dinámico por uso

Parámetro del pool: **`pool_cost_equal_share_ratio`** = α (ej. **0,5** → mitad y mitad).

\[
\text{tramo\_igual} = \alpha \cdot \text{costo\_total\_pool}
\]

\[
\text{tramo\_dinámico} = (1 - \alpha) \cdot \text{costo\_total\_pool}
\]

**Parte igualitaria** (cada comercio activo paga lo mismo):

\[
\text{equal\_share}_b = \frac{\text{tramo\_igual}}{\lvert \text{comercios activos} \rvert}
\]

**Parte dinámica** (según uso del comercio \(b\)):

\[
\text{peso}_b = \frac{u_b}{\sum_{b'} u_{b'}}
\quad\text{(si } \sum u = 0 \text{, repartir en partes iguales o solo tramo igual)}
\]

\[
\text{dynamic\_share}_b = \text{tramo\_dinámico} \cdot \text{peso}_b
\]

**Métrica de uso \(u_b\)** (recomendada MVP):

\[
u_b = n_b = \text{\# pedidos DELIVERED del comercio } b \text{ en el período}
\]

Alternativas futuras: horas de rider atribuibles al comercio, monto de pedidos, mix ponderado.

**Total comercio:**

\[
\text{costo\_comercio}_b = \text{equal\_share}_b + \text{dynamic\_share}_b
\]

Verificación: \(\sum_b \text{costo\_comercio}_b = \text{costo\_total\_pool}\) (salvo redondeos).

### 4.3 Ejemplo numérico (reparto 50 / 50)

Período: 2 comercios activos (A, B). α = 0,5. Costo total pool = **$400.000** (todas las horas de motos del período).

| Tramo | Monto |
|-------|-------|
| Igual (50 %) | 200.000 → **100.000** c/u |
| Dinámico (50 %) | 200.000 |

Uso: \(n_A = 100\), \(n_B = 50\) → \(u_A = 2/3\), \(u_B = 1/3\).

| Comercio | Equal | Dynamic | **Total** |
|----------|-------|---------|-----------|
| A | 100.000 | 133.333 | **233.333** |
| B | 100.000 | 66.667 | **166.667** |
| **Σ** | 200.000 | 200.000 | **400.000** |

Si B tuvo **cero pedidos** pero igual está en el pool: paga su mitad del tramo igual (100.000) y **0** del dinámico ponderado (o su fracción mínima si \(\sum u = 0\) con regla de fallback).

### 4.4 Fee de plataforma

**Implementado:** el costo operativo se calcula automáticamente en la liquidación (`PlatformUsageFeeService`): infra prorrateada + uso medido (pedidos, entregas, planificación). Se reparte en **partes iguales** entre comercios (`platform_fee`); **no** pasa por α ni por \(n_b\). Detalle: [`modelo-de-costos-informe.md`](./modelo-de-costos-informe.md) §6.

### 4.5 Cuadro resumen

| Quién | Qué pasa |
|-------|----------|
| **Moto** | Cobra **solo** horas × tarifa (§3). |
| **Pool** | Arma `costo_flota` = suma de horas; `fee_plataforma_periodo` = uso automático (§4.4). |
| **Comercio** | Paga `equal_share` + `dynamic_share` (sobre flota) + `platform_fee` (igualitario). |
| **Standby sin pedidos** | Las horas igual se pagan al rider; el tramo **igualitario** α socializa ese costo entre todos los comercios. |

---

## 5. Turnos granulares, cupos y gestión por el pool

El informe pide cobertura en almuerzo, cena y fines de semana, pero **no** implica un único bloque 08:00–21:00 con todas las motos encendidas: es inviable para comercios (pagan horas ociosas) y para riders (no hay demanda continua). El pool publica **slots cortos** con **cupo**; cada moto **reserva** los que puede cubrir.

**Estado en código hoy:** slots, reservas, check-in/out y filtro de planning por turno activo; elegibilidad = check-in en slot vigente (sin flag `available`).

### 5.1 Por qué granular (no 8–21)

| Problema del bloque único | Solución con slots |
|---------------------------|-------------------|
| Todas las motos “activas” 13 h sin pedidos | Solo se reservan bloques con demanda esperada |
| Costo total inflado | `costo_total_pool` = suma de horas **realmente reservadas y cumplidas** |
| Imposible planificar flota | Admin ve cupos libres/ocupados por franja |
| Rider no puede combinar vida laboral | Elige bloques concretos (ej. solo cena mar–jue) |

### 5.2 Catálogo de slots del pool (`PoolShiftSlot`)

Plantilla recurrente que define el administrador del pool:

| Campo | Ejemplo | Notas |
|-------|---------|-------|
| `pool_id` | 1 | |
| `day_of_week` | `TUESDAY` | O fecha puntual para excepciones |
| `start_time` / `end_time` | 12:00 – 14:00 | Duración típica **1–3 h**, no jornada entera |
| `label` | `LUNCH_EARLY` | |
| `max_motorcycles` | 2 | Cupo: máximo de motos **simultáneas** en ese slot |
| `active` | true | |

**Ejemplo de grilla** (lun–vie, pool centro):

| Slot | Horario | Cupo motos |
|------|---------|------------|
| L1 | 11:30 – 13:30 | 2 |
| L2 | 13:30 – 15:30 | 3 |
| C1 | 19:00 – 21:00 | 2 |
| C2 | 21:00 – 23:00 | 2 |

Entre semana y fin de semana pueden existir plantillas distintas. La asignación automática solo considera riders con **suscripción vigente y check-in activo** en el slot actual.

### 5.3 Alta al pool: elección de turnos por la moto

Al **unirse al pool** (invitación aceptada + términos §5.12):

1. Se muestra la **grilla de slots** disponibles (con cupo libre).
2. El rider marca los bloques que **se compromete a cubrir** (próximas 1–2 semanas o ventana rodante).
3. El sistema crea `ShiftReservation` (`rider_id`, `slot_id`, `status=BOOKED`).

Reglas:

- No se puede reservar si `count(BOOKED) >= max_motorcycles` para ese slot.
- El rider puede reservar **varios slots no contiguos** (ej. solo L2 y C1).
- Admin puede reservar en nombre del rider o bloquear slots.

### 5.4 Modificación y baja de turno (antelación)

| Acción | Antelación mínima (config) | Efecto |
|--------|---------------------------|--------|
| **Cancelar** reserva | `SHIFT_CANCEL_NOTICE_HOURS` (ej. 24 h) | Libera cupo; sin horas facturables ese día |
| **Cambiar** a otro slot | Misma antelación | Si hay cupo en destino → mueve booking |
| **Cancelar tarde** (dentro de ventana) | &lt; antelación | Penalización §6 (`SHIFT_LATE_CANCEL`); cupo puede quedar vacío → alerta admin |
| **No-show** el día del slot | — | Sin horas; `SHIFT_NO_SHOW`; escalamiento §5.11 |

No se espera que el rider cancele “en el momento del pedido”: al estar en el pool **acepta asignaciones** en los slots que reservó (§5.10).

### 5.5 Capas operativas (resumen)

| Capa | Rol |
|------|-----|
| **`PoolShiftSlot`** | Oferta de franja + cupo (admin pool). |
| **`ShiftReservation`** | Compromiso del rider por slot. |
| **check-in activo** | Presencia real el día del slot → habilita horas facturables y asignación. |
| **Auto-assign** | Solo riders con booking activo en el slot horario actual. |

### 5.6 Cómo el turno afecta el honorario y el reparto comercios

| ID | Política | Efecto |
|----|----------|--------|
| **H1** | Horas del **slot cumplido** (default) | `horas_facturables` = duración del slot (o presencia válida si sale antes con check-out) |
| **H2** | Sin check-in | 0 horas ese slot |
| **H3** | Presencia mínima (check-in + GPS ≥ Y %) | Reduce horas si no cumple umbral |
| **U1** | Uso comercio para tramo dinámico | \(u_b = n_b\) (pedidos entregados del local) |

**MVP:** H1 + U1; snapshot con `hours_billed`, `H_r` por rider y `equal_share` / `dynamic_share` por comercio.

### 5.7 Medición de horas facturables

Prioridad de implementación:

1. **Reserva + slot** (`ShiftReservation` + `PoolShiftSlot`): inicio/fin del bloque + `checked_in_at` / `checked_out_at`.
2. **Log de disponibilidad** (fase 1.5): tabla `rider_availability_log` (`rider_id`, `available`, `at`) para auditar intervalos.
3. **GPS en geocerca** (opcional estricto): solo cuentan minutos con `location_updated_at` fresco y dentro del radio del pool — evita cobrar si el rider se fue de la zona.
4. **Fallback sin turnos en BD:** si solo hay `PATCH availability` en el período, estimar bloques continuos con `available=true` (menos defendible ante disputas).

**Regla sin pedidos (acordada):**

```
¿Turno cumplido (check-in + reglas H1)?
   SÍ → horas_facturables = duración válida del turno  →  H_r = tarifa × horas
   NO → ver §5.11 (no-show, etc.)
¿Hubo entregas?
   → Solo afecta reparto §4 entre comercios (tramo dinámico), no el $/h del rider
```

### 5.8 Check-in / check-out el día del slot

| Evento | Origen | Uso |
|--------|--------|-----|
| `SHIFT_CHECK_IN` | App móvil al iniciar turno | Marca inicio; valida que está en geocerca del pool |
| `SHIFT_CHECK_OUT` | App al finalizar | Cierra turno; deja de contar tiempo |
| `SHIFT_NO_SHOW` | Scheduler: turno empezó sin check-in | Dispara penalización §6.2 |

### 5.9 Relación con asignación y optimizador

- Solo riders con **`ShiftReservation` vigente y check-in activo** en el slot horario corriente entran al pool de candidatos.
- **Penalización operativa** (`LOAD_PENALTY_METERS`) ≠ penalización económica (§6).
- Cupo por slot evita “infinitas motos” en el mismo bloque → la planificación y el costo total permanecen acotados.

### 5.10 Política de pool: aceptación obligatoria (sin rechazo discrecional)

**Regla de producto (acordada):** incorporarse a un pool implica aceptar el **reglamento cooperativo**: el sistema puede **asignarte pedidos** dentro de tu turno, radio y cupo operativo, y debés ejecutarlos. **No** hay “tomar o dejar” pedido a voluntad como en un marketplace.

| Modo | Quién asigna | ¿Rechazo del rider? |
|------|----------------|---------------------|
| **Pool cooperativo (objetivo)** | Backend (`PoolAutoAssignmentService` / admin) | **No** — obligación de cumplir o reportar **incidencia** |
| **Cola abierta (legacy / demo)** | El rider toma un `PENDING` desde la app (`asignarRepartidor`) | Implícitamente “acepta” al tomarlo; no es el modelo del pool |

El informe (REQ 4) menciona “aceptar o rechazar” en la app; para **miembros de pool** eso se interpreta como: **notificación + inicio de ruta**, no como opt-out por pedido. El rechazo puntual queda **fuera de alcance** salvo baja del pool o intervención del administrador.

**Inconsistencias en el código hoy (documentar en defensa):**

| Componente | Comportamiento actual | Alineación con pool |
|------------|----------------------|---------------------|
| `PoolAutoAssignmentService` | `POST` interno → `assignRider` → `ASSIGNED` | ✅ Correcto: asignación sin consentimiento por pedido |
| `PedidosScreen` | Lista `PENDING` + botón “Aceptar” (auto-asignación al rider logueado) | ⚠️ Modelo “marketplace”; convive con auto-assign |
| `HomeScreen` | Botones Aceptar / **Rechazar** | ❌ Rechazar **solo quita de la UI**; no llama al backend |
| API | No existe `POST .../reject` ni des-asignación por rider | ✅ Coherente con obligatoriedad; falta **reassign** admin |

**Flujo objetivo en mobile (pool):**

1. Rider hace **check-in** del slot (§5.8) → elegible para asignaciones.
2. Llega asignación → push + pantalla “Pedido #N en tu ruta” (sin rechazar).
3. Rider marca **retirado / en camino / entregado** o **incidencia** (dirección errónea, cliente ausente).
4. Si no puede cumplir: **incidencia** o contacto admin — **no** botón “Rechazar pedido”.

### 5.11 Repartidor no se conecta en su horario — detección y resolución

“No conectarse” puede significar varias cosas; el sistema debe tratarlas por separado.

| # | Situación | Cómo detectarla | Resolución operativa | Efecto honorario (§6) |
|---|-----------|-----------------|----------------------|------------------------|
| **N1** | **No hace check-in** al inicio del slot reservado | `ShiftReservation` `BOOKED` y pasaron > `SHIFT_CHECK_IN_GRACE_MINUTES` sin `checked_in_at` | Marcar `NO_SHOW`; no auto-assign; alerta admin | **0 horas**; `SHIFT_NO_SHOW` |
| **N2** | Check-out antes de fin de slot | `checked_out_at` antes de `slot.end` | Deja de recibir asignaciones | Prorrateo H3 según presencia |
| **N3** | Check-in activo pero **sin GPS** reciente | `location_updated_at` > `RIDER_LOCATION_MAX_STALE_SECONDS` | No asignar nuevos pedidos (planning ya degrada); pedir actualizar ubicación en app | No penalizar si no hubo asignación; si hubo asignación previa con GPS viejo → ver N5 |
| **N4** | Asignado (`ASSIGNED`) y **no avanza** estado | Pasan > `ASSIGNED_STALE_MINUTES` sin `IN_TRAVEL` | Notificación → admin **reasigna** a otro rider con slot activo | `ORDER_NON_COMPLIANCE` / `ORDER_ABANDONED` opcional |
| **N5** | `IN_TRAVEL` pero sin progreso / offline prolongado | Sin cambios de ubicación ni estado > umbral | Incidencia automática; admin reasigna o cancela con reglas de negocio | Misma línea que N4 |
| **N6** | **Cierra sesión** / desinstala app en turno | check-out al logout (hoy en `AuthContext`) | Dejar de asignar; pedidos `ASSIGNED` activos → **reassign** obligatorio | Logout no es excusa; puede contar como abandono de turno (N2/N4) |
| **N7** | Slot cumplido **sin pedidos** (baja demanda) | Check-in activo en el bloque | Sin penalización | **Cobra horas del slot**; comercios financian vía tramo **igualitario** α (§4). |

**Reasignación de pedidos** (crítico cuando N4–N6):

```
Pedido ASSIGNED a rider ausente
        │
        ▼
Admin o job automático (tras gracia)
        │
        ├─► Desasignar: rider_id=null, status=PENDING (o cola interna)
        └─► Nueva corrida PoolAutoAssignmentService → otro rider
```

Reglas:

- El rider original **no** cobra horas extra por un pedido que no entregó; las horas del **slot ya cumplido** no se devuelven salvo no-show (N1).
- Opcional: penalización fija por pedido abandonado (`ORDER_ABANDONED`).
- El comercio no debe quedar sin servicio si hay otro rider libre en el pool.

**Escalamiento de faltas de conexión / cumplimiento (sugerido):**

| Falta en período (ej. semana) | Acción |
|-------------------------------|--------|
| 1.ª | Aviso en app + registro `RiderComplianceEvent` |
| 2.ª | Penalización monetaria §6 (`SHIFT_NO_SHOW` o monto fijo) |
| 3.ª | Suspensión temporal del pool (`active=false` o flag `pool_suspended`) |
| Grave (pedido abandonado con efectivo) | Baja del pool + `cash_settlement_blocked` + compensación |

### 5.12 Contrato al unirse al pool (texto / datos)

Al aceptar invitación o `join-pool`, persistir:

- `pool_membership_terms_accepted_at`
- Versión del reglamento (PDF o markdown)
- Grilla de **slots reservados** (IDs y horarios)
- Cláusula: aceptación de asignaciones en slots reservados; cancelación solo con antelación §5.4

Esto sustenta penalizaciones ante disputas (“no sabía que no podía rechazar”).

### 5.13 Parámetros operativos (slots y conexión)

| Parámetro | Ejemplo | Uso |
|-----------|---------|-----|
| `SHIFT_CHECK_IN_GRACE_MINUTES` | 15 | Antes de N1 / `SHIFT_NO_SHOW` |
| `ASSIGNED_STALE_MINUTES` | 20 | Antes de N4 / reassign |
| `POOL_AUTO_REASSIGN_ENABLED` | true | Job que desasigna y reencola |
| `OPERATIONAL_TIMEZONE` | `America/Argentina/Buenos_Aires` | Zona global para día operativo y recurrencia |
| `SHIFT_ATTENDANCE_MIN_PCT` | 80 | Para facturar 100 % de horas del slot (H3) |
| `SHIFT_CANCEL_NOTICE_HOURS` | 24 | Antelación para cancelar/modificar booking |
| `DEFAULT_SLOT_DURATION_MINUTES` | 120 | Granularidad típica al crear plantilla |

---

## 6. Penalizaciones, bonificaciones y bloqueos

Separar tres ejes que el informe mezcla en “antifraude” y “liquidaciones”:

| Eje | Efecto | ¿Impide seguir repartiendo? | ¿Reduce honorario? |
|-----|--------|----------------------------|-------------------|
| **Operativo** | `cash_settlement_blocked`, tope efectivo | Sí | No (directo) |
| **Económico** | Penalizaciones \(P_r\) | No (salvo deuda acumulada) | Sí |
| **Exclusión** | Rider dado de baja / fraude grave | Sí | Puede anular \(H_r\) pendiente del período en curso |

### 6.1 Catálogo de penalizaciones (propuesta)

Cada ítem genera un registro `RiderHonorarioAdjustment` (tipo `PENALTY`, monto, motivo, `order_id` opcional, `created_at`).

| Código | Descripción | Cálculo sugerido | Evidencia |
|--------|-------------|------------------|-----------|
| `CASH_SHORTAGE` | Efectivo no rendido / faltante comprobado | Monto faltante (informe: descuento en próxima liquidación) | `Payment`, rendición rechazada |
| `SHIFT_NO_SHOW` | No se presentó al slot reservado | Monto fijo por slot (sin horas facturadas) | `ShiftReservation` sin check-in |
| `SHIFT_LATE_START` | Check-in > N min después del inicio | Reduce `horas_facturables` o monto fijo | Timestamps turno |
| `SHIFT_LATE_CANCEL` | Canceló reserva dentro de ventana de antelación (§5.4) | Monto fijo | `ShiftReservation` |
| `SLA_DELIVERY_LATE` | Entrega fuera de ventana vs `estimated_ready_time` + margen | Fijo por pedido | `delivered_at`, SLA pool |
| `ORDER_REJECT_ABUSE` | *(Legacy)* Muchos rechazos | Fijo si rechazos > umbral | No aplica en pool cooperativo (§5.10) |
| `ORDER_ABANDONED` | `ASSIGNED`/`IN_TRAVEL` sin avance; reasignado (§5.11 N4–N6) | Fijo por pedido | Timestamps + log reassign |
| `SHIFT_ABSENT` | Slot reservado sin check-in ni `available` (N1+N2) | Igual que `SHIFT_NO_SHOW` | Booking + availability |
| `ORDER_NON_COMPLIANCE` | No inició viaje tras asignación obligatoria | Escalonado | §5.11 N4 |
| `GEOFENCE_VIOLATION` | Entrega fuera de radio del pool | Por evento o por pedido | Coords vs `operation_radius_meters` |
| `INCIDENT_CONFIRMED` | Incidencia grave confirmada por admin | Monto manual | Ticket admin |
| `OFF_SLOT_DELIVERY` | Entrega fuera del slot reservado activo | No cuenta para \(u_b\) o penalización explícita | §5.6 |

**Regla:** una misma falta no debe descontarse dos veces (ej. `CASH_SHORTAGE` vía \(C_r^{\text{efectivo}}\) **y** `CASH_SHORTAGE` en \(P_r\)) — usar un solo canal.

### 6.2 Catálogo de bonificaciones (opcional)

| Código | Descripción | Cálculo sugerido |
|--------|-------------|------------------|
| `PEAK_SHIFT_COMPLETION` | Cumplió 100 % de slots reservados en la semana | +X % sobre \(H_r\) del período |
| `HIGH_UTILIZATION` | Entregas / hora de turno > umbral | Monto fijo |
| `ZERO_INCIDENTS` | Sin incidencias ni faltantes de efectivo | +Y % sobre \(H_r\) del período |

### 6.3 Orden de aplicación al cerrar liquidación

```
honorario_bruto_r     (§3.1 con reglas §5)
        −  P_r         (suma penalizaciones no duplicadas con efectivo)
        +  B_r         (bonificaciones)
        −  C_r_efectivo (compensación antifraude, si no está ya en P_r)
        =  honorario_neto_r
```

Persistir en snapshot: desglose por código (`adjustments[]`).

### 6.4 Bloqueos vs penalizaciones

| Situación | Comportamiento |
|-----------|----------------|
| `cash_settlement_blocked = true` | Puede seguir apareciendo en liquidación histórica; **nuevas** asignaciones bloqueadas (`OrderService`). |
| Deuda `honorario_neto_r < 0` | Acumular `rider_balance_debt`; descontar en liquidaciones futuras (informe). |
| Fraude grave (exclusión del pool) | Admin da de baja rider; opcional: anular \(H_r\) pendiente del período. |

### 6.5 Quién carga penalizaciones

| Rol | Puede |
|-----|--------|
| **Sistema** | Automático: `CASH_SHORTAGE`, `SLA_*`, `GEOFENCE_*`, `SHIFT_NO_SHOW` |
| **Admin pool** | Manual: `INCIDENT_CONFIRMED`, ajustes excepcionales |
| **Comercio** | No penalizar honorario directamente (solo reportar incidencia) |

### 6.6 UI / API previstas

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/riders/{id}/honorario-adjustments?from=&to=` | Lista penalizaciones/bonos |
| `POST` | `/api/pools/{id}/honorario-adjustments` | Admin: ajuste manual |
| `GET` | `/api/liquidations/{id}/honorarios` | Incluye `bruto`, `penalties`, `bonuses`, `neto` |

---

## 7. Flujo operativo

```
Pedidos DELIVERED en período
        │
        ▼
Sumar horas por slot cumplido → H_r (§3, §5)
        │
        ▼
Agregar n_b por comercio (uso dinámico §4)
        │
        ▼
costo_total_pool = Σ H_r → reparto α / (1−α) por comercio (§4)
        │
        ▼
honorario_neto_r = H_r − penalizaciones + bonos − efectivo (§6)
        │
        ▼
Calcular costo_comercio_b (§4)
        │
        ▼
Liquidación: persistir resumen + (opcional) PaymentType RIDER_FEE / LIQUIDATION_COMPENSATION
        │
        ▼
Web: módulo "Costos del servicio" + detalle por comercio y por repartidor
```

### 7.1 Disparadores

- Al **cerrar** una `Liquidation` (`POST /api/liquidations/{id}/close` o job automático).
- Consulta previa sin persistir: `GET .../honorarios/preview` para el período.

### 7.2 Separación del efectivo del cliente

| Flujo | Campo / tipo | No confundir con |
|-------|----------------|------------------|
| Cliente paga en efectivo al repartidor | `Order.amount`, `CASH_COLLECTED` | Honorario |
| Repartidor rinde efectivo al comercio | `CASH_SETTLED` | Honorario |
| Pool reconoce trabajo del repartidor | `RIDER_FEE` o `LIQUIDATION_COMPENSATION` (nuevo uso) | Cobro al cliente |

### 7.3 Fraude y compensaciones (informe)

Si un repartidor no rinde efectivo, el faltante se descuenta en **liquidaciones pendientes** (REQ 5). Se modela como \(C_r^{\text{efectivo}}\) o penalización `CASH_SHORTAGE` (§6.1), no ambas. Ver fórmula **honorario_neto** en §3.1.

---

## 8. Datos y persistencia propuestos

### 8.1 Configuración en `Pool` (sugerido)

| Campo | Descripción |
|-------|-------------|
| `motorcycle_hourly_rate` | ARS/hora para `MOTORCYCLE`. |
| `pool_cost_equal_share_ratio` | α (ej. 0,5) — tramo igualitario vs dinámico (§4). |
| `hourly_billing_increment_minutes` | 15 o 30 — redondeo de horas facturables. |
| `hourly_min_presence_pct` | ej. 70 — % del slot con `available` + GPS (H3). |
| `shift_cancel_notice_hours` | Antelación para cancelar booking (§5.4). |
| `monthly_platform_fee` | Fee de plataforma (prorrateable). |
| `honorario_vehicle_types` | p.ej. `MOTORCYCLE` only. |
| `honorario_hour_policy` | `H1`…`H3` (§5.6). |
| `sla_delivery_margin_minutes` | Margen SLA. |
| `pool_enforce_shift_on_assign` | Solo riders con booking en slot actual. |

### 8.2 Turnos granulares (fase 2 — extensión pool)

| Entidad | Campos clave |
|---------|----------------|
| `PoolShiftSlot` | `pool_id`, `day_of_week`, `start_time`, `end_time`, `max_motorcycles`, `label`, `active` |
| `ShiftReservation` | `rider_id`, `slot_id`, `date` (instancia), `status` (`BOOKED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`), `checked_in_at`, `checked_out_at` |
| `RiderHonorarioAdjustment` | `rider_id`, `liquidation_id` opcional, `type`, `code`, `amount`, `order_id`, `notes` |

### 8.3 Override por comercio (opcional)

| Campo en `Business` | Descripción |
|---------------------|-------------|
| `dynamic_usage_weight` | Multiplicador de \(u_b\) si en el futuro se pondera distinto a \(n_b\). |

### 8.4 Snapshot al cerrar liquidación

Tabla o JSON persistido `liquidation_honorario_snapshot`:

- Por rider: `hours_billed`, `hourly_rate`, `H_r`, `penalties_total`, `bonuses_total`, `cash_compensation`, `net`, `adjustments[]`, `bookings[]` (slot, horas, pedidos en slot).
- Por business: `equal_share`, `dynamic_share`, `deliveries_count` (\(n_b\)), `platform_fee`, `total_cost`.
- Pool: `costo_total_pool`, `alpha`, `reconciliation_ok` (\(\sum_b \text{costo}_b = \text{costo\_total}\)).
- Metadatos: `honorario_policy_version`, `hour_policy` (H1–H3).

Idempotencia: un solo snapshot por `liquidation_id`.

---

## 9. API propuesta (backend)

Extiende `LiquidationController` / nuevo `HonorarioService`:

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/liquidations/{id}/honorarios` | Honorarios por repartidor + desglose por comercio. |
| `GET` | `/api/liquidations/{id}/costos-comercio` | REQ 7: equal + dynamic + fee por comercio. |
| `GET` | `/api/pools/{id}/shift-slots` | Grilla de slots con cupo disponible. |
| `POST` | `/api/pools/{id}/shift-bookings` | Rider reserva slots al unirse o después. |
| `DELETE` | `/api/shift-bookings/{id}` | Cancelar con antelación (§5.4). |
| `GET` | `/api/pools/{id}/honorarios/preview?from=&to=` | Simulación sin cerrar período. |
| `POST` | `/api/liquidations/{id}/close` | Existente; al cerrar, calcula y persiste snapshots. |

**DTO de ejemplo — honorario por repartidor**

```json
{
  "liquidation_id": 12,
  "pool_id": 1,
  "rider_id": 2,
  "vehicle_type": "MOTORCYCLE",
  "hours_billed": 10.0,
  "hourly_rate": 8000,
  "gross_honorario": 80000,
  "penalties_total": 5000,
  "bonuses_total": 0,
  "cash_compensation": 0,
  "net_honorario": 75000,
  "hour_policy": "H1",
  "slots_completed": 5
}
```

**DTO — costo por comercio (REQ 7)**

```json
{
  "liquidation_id": 12,
  "pool_id": 1,
  "costo_total_pool": 400000,
  "equal_share_ratio": 0.5,
  "businesses": [
    { "business_id": 1, "deliveries": 100, "equal_share": 100000, "dynamic_share": 133333, "total": 233333 },
    { "business_id": 2, "deliveries": 50, "equal_share": 100000, "dynamic_share": 66667, "total": 166667 }
  ]
}
```

---

## 10. Reglas de negocio

1. Solo cuentan pedidos en estado **`DELIVERED`** con `delivered_at` (o `delivered_date`) dentro del período.
2. El pedido debe pertenecer a un comercio del **mismo pool** que el repartidor.
3. Si el repartidor no es moto y la política es `MOTORCYCLE` only → \(H_r = 0\) (configurable).
4. Comercio dado de baja a mitad de período: definir si sigue en \(\lvert \text{comercios activos} \rvert\) para el base (recomendado: solo días activos).
5. **No** usar `Order.amount` como honorario; es el valor del pedido para el cliente.
6. Penalización automática y compensación por efectivo: **un solo canal** por faltante (§6.1 / §6.3).
7. Pedidos fuera del slot reservado activo: no cuentan para \(u_b\) salvo política explícita.
8. **Miembro de pool:** no puede rechazar pedidos asignados; incumplimiento → §5.11 y §6.
9. **Cupo de slot:** no más reservas que `max_motorcycles`; cancelación con antelación §5.4.

---

## 11. Casos borde

Tabla de referencia para implementación y tests. Cada fila debe tener **comportamiento definido** en `HonorarioService` (no dejar `NaN`, división por cero ni montos negativos silenciosos).

### 11.1 Uso dinámico y reparto comercios (\(n_b\), α)

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B1** | \(n_b = 0\) (comercio sin entregas) | `dynamic_share_b = 0`; sigue pagando `equal_share_b` (tramo α). |
| **B2** | Pool entero sin entregas (`\sum_b n_b = 0`) | Tramo dinámico: repartir **en partes iguales** entre comercios activos o 100 % al tramo igual (config). **\(H_r\)** de riders sigue si hubo slots cumplidos (N7). |
| **B3** | Comercio con pedidos pero rider sin entregas de ese local | No afecta \(H_r\) del rider; solo mueve `dynamic_share` hacia comercios con mayor \(n_b\). |
| **B4** | Un comercio concentra todas las entregas | Se lleva casi todo el tramo \((1-\alpha)\); válido por diseño. |
| **B5** | Redondeo en `dynamic_share_b` | `BigDecimal` HALF_UP; ajuste ±0,01 al comercio con mayor peso (B20). |
| **B6** | Pedido `DELIVERED` pero `delivered_at` **fuera** del período | **No cuenta** (límite del período es la fecha de entrega, no creación ni asignación). |
| **B7** | Pedido `DELIVERED` con `delivered_at` **null** | **No cuenta** hasta tener timestamp; log `missing_delivered_at` en preview. Evitar inferir por `assigned_date`. |
| **B8** | Pedido `ASSIGNED` / `IN_TRAVEL` / `CANCELLED` en el período | **No cuenta** para honorarios (solo `DELIVERED`). |
| **B9** | Pedido entregado en el período pero **re-asignado** antes de entregar (mismo `rider_id` final) | Cuenta el `rider_id` al momento de `DELIVERED` (estado persistido). |
| **B10** | Moto con **cero entregas** pero slots cumplidos | \(H_r > 0\) por horas; comercios pagan vía α + fallback dinámico (B2). |
| **B52** | Moto con entregas pero **sin booking** (legacy) | Error “falta slot” o fallback `available` según config. |
| **B53** | Slot 3 h, check-out a los 2 h | Facturar 2 h o 3 h según `HOURLY_BILL_PLANNED_IF_NO_CHECKOUT`. |
| **B54** | Reserva con cupo lleno | Rechazar `409 SLOT_FULL`. |
| **B55** | Cancelación con antelación suficiente | Libera cupo; 0 h ese día. |
| **B56** | Cancelación tardía | `SHIFT_LATE_CANCEL`; 0 h. |
| **B11** | Rider hizo entregas solo en comercios de **otro pool** (inconsistencia de datos) | **Excluir** del cálculo; error de integridad o warning en admin. Regla §8.2: mismo pool negocio–rider. |
| **B12** | `rider_id` null en `DELIVERED` | Cuenta en \(n_b\); auditoría en snapshot. |

### 11.2 Reparto α y costo por comercio (REQ 7)

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B13** | **Un solo** comercio activo | `equal_share` = α × total; `dynamic_share` = resto. |
| **B14** | **Cero** comercios activos | Error `"no_active_businesses"`. |
| **B15** | Comercio **incorpora** a mitad del período | Prorratear `equal_share` y fee; \(n_b\) desde `joined_at`. |
| **B16** | Comercio **sale** a mitad | Sale del divisor α desde `left_at`. |
| **B17** | Comercio activo, **sin pedidos** | Paga `equal_share`; `dynamic_share = 0` (salvo B2). |
| **B18** | `costo_total_pool = 0` | Costos comercio 0 (sin horas moto). |
| **B19** | α = 1 | 100 % igualitario; ignora \(n_b\). |

### 11.3 Montos, redondeo y cierre

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B20** | Redondeo en `dynamic_share_b` | `BigDecimal` HALF_UP; ajuste ±0,01 al comercio con mayor peso. |
| **B21** | Cerrar liquidación **dos veces** | Idempotente: segundo `close` no recalcula ni duplica snapshot; devuelve el mismo resultado. |
| **B22** | Preview y luego llegan entregas nuevas antes del `close` | Preview es **no vinculante**; `close` recalcula con datos al momento del cierre. UI: aviso “valores provisorios”. |
| **B23** | Liquidación **reabierta** (futuro) | Fuera de MVP: si se permite, invalidar snapshot anterior y recalcular con auditoría. MVP: liquidación `CLOSED` es inmutable. |
| **B24** | Honorario rider + compensación por fraude de efectivo | `neto_r = honorario_r - compensaciones_r`. Si compensación > honorario → `neto_r` negativo permitido; registrar deuda al rider, **no** bloquear el cálculo. |
| **B25** | Rider `cash_settlement_blocked` | **No afecta** el cálculo del honorario del período (sí puede afectar **pago** efectivo al rider en otro flujo). |

### 11.4 Vehículo y política “solo motos”

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B26** | Rider `BIKE` / `CAR`; política `MOTORCYCLE` only | Sin \(H_r\) (default). |
| **B27** | Rider cambia `vehicle_type` en el período | Tipo al cierre o por slot (MVP: al cierre). |
| **B28** | Pool sin motos con horas facturables | `costo_total_pool = 0`; alerta admin. |

### 11.6 Coherencia contable

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B31** | \(\sum_b \text{costo\_comercio}_b\) vs `costo_total_pool` | Debe coincidir (± redondeo B20). Flag `reconciliation_ok`. |
| **B32** | \(\sum_r H_r\) vs `costo_total_pool` | Igualdad antes de fee plataforma. Standby sin pedidos incluido en α. |

### 11.7 Horarios y turnos

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B33** | Entrega fuera del slot reservado activo | No cuenta en \(n_b\) salvo política explícita. |
| **B34** | Entrega dentro del slot con booking activo | Cuenta en \(n_b\). |
| **B35** | Check-in 20 min tarde en slot 12–14 | OK o `SHIFT_LATE_START` según tolerancia. |
| **B36** | No-show en slot A, entregas en slot B mismo día | 0 h en A; \(n_b\) solo por entregas en B. |
| **B37** | `available=false` con entrega previa | Cuenta en \(n_b\) si `DELIVERED`; no suma horas del slot. |
| **B38** | DST | Zona `America/Argentina/Buenos_Aires`. |
| **B39** | Dos bookings solapados | No duplicar horas; rechazar solape al reservar. |
| **B57** | Admin reduce `max_motorcycles` con reservas existentes | No bajar por debajo de reservas vigentes o forzar cancelación con aviso. |

### 11.8 Penalizaciones y neto

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B40** | Mismo faltante de efectivo en \(P_r\) y \(C_r^{\text{efectivo}}\) | Rechazar duplicado al persistir; aplicar una vez. |
| **B41** | `SLA_DELIVERY_LATE` pero pedido sin `estimated_ready_time` | No aplicar SLA automático; log `sla_skipped`. |
| **B42** | Penalización manual después del `close` | No alterar snapshot cerrado; va a período siguiente o requiere reapertura (B23). |
| **B43** | Bonificación + penalización mismo rider mismo día | Ambas en `adjustments[]`; neto = bruto − sum(pen) + sum(bonus) − cash. |
| **B44** | Rider excluido del pool a mitad de período | Entregas hasta `left_at` cuentan; turnos futuros cancelados; \(H_r\) solo por turnos cumplidos antes de la baja. |
| **B45** | Cero penalizaciones y cero bonos | `honorario_neto = honorario_bruto − C_efectivo` (si hay). |

### 11.10 Pool obligatorio, rechazo y conexión

| Caso | Situación | Comportamiento esperado |
|------|-----------|-------------------------|
| **B46** | Rider “rechaza” en UI legacy (`HomeScreen`) | No afecta backend; pedido sigue `PENDING` o `ASSIGNED` por auto-assign. Eliminar rechazo en UI pool. |
| **B47** | Auto-assign con rider en turno pero `available=false` | No asignar (ya filtra `OrderService` / planning). |
| **B48** | Reassign a rider B | B entrega → cuenta en \(n_b\); A penalización opcional. |
| **B49** | No-show slot A, entrega slot B | 0 h en A; \(n_b\) por entregas en B. |
| **B50** | Demanda cero en turno con check-in correcto | **Cobra horas completas** (N7); sin penalización. |
| **B51** | Rider intenta `assign` manual de `PENDING` en pool con auto-assign | Permitir o bloquear por config `POOL_ALLOW_SELF_ASSIGN`; default: desalentar si auto-assign activo. |

### 11.11 Tests unitarios sugeridos (mínimo)

| ID | Escenario |
|----|-----------|
| T-B2 | Pool sin entregas → tramo dinámico en fallback; \(H_r\) por slots. |
| T-B4 | Un comercio con 100 % de \(n_b\) → se lleva todo el tramo dinámico. |
| T-B54 | Cupo lleno → 409. |
| T-B55 | Cancelación con antelación → cupo libre. |
| T-B6 | Entrega un segundo después de `period_end` → excluida. |
| T-B13 / T-B14 | Un comercio vs cero comercios en base. |
| T-B20 | Tres riders, dynamic_share que no divide exacto → suma exacta tras ajuste. |
| T-B24 / T-B45 | Neto con compensación efectivo. |
| T-B31 | Snapshot con flag de reconciliación. |
| T-B33 / T-B34 | Entrega en borde de franja horaria. |
| T-B40 | Anti-doble descuento efectivo. |
| T-B36 | No-show: 0 horas en ese turno. |
| T-B48 | Reassign — \(n_b\) atribuido al rider que entrega. |
| T-B50 | 3 h turno, 0 pedidos → `hourly_amount = 3 × rate`. |

---

## 12. Parámetros de configuración (env / YAML)

| Parámetro | Ejemplo | Efecto |
|-----------|---------|--------|
| `MOTORCYCLE_HOURLY_RATE` | 8000 | ARS/hora. |
| `POOL_COST_EQUAL_SHARE_RATIO` | 0.5 | α — mitad igual / mitad dinámico. |
| `HOURLY_BILLING_INCREMENT_MINUTES` | 15 | Redondeo de horas. |
| `HOURLY_MIN_PRESENCE_PCT` | 70 | Umbral H3. |
| `HOURLY_BILL_PLANNED_IF_NO_CHECKOUT` | false | Factura slot planificado si sale antes. |
| `HONORARIO_VEHICLE_TYPES` | `MOTORCYCLE` | Tipos que facturan horas. |
| `POOL_PLATFORM_FEE_MONTHLY` | 15000 | Fee plataforma. |
| `HONORARIO_HOUR_POLICY` | `H1` | §5.6. |
| `SHIFT_CANCEL_NOTICE_HOURS` | 24 | §5.4. |
| `SHIFT_LATE_TOLERANCE_MINUTES` | 10 | Antes de `SHIFT_LATE_START`. |
| `SHIFT_NO_SHOW_PENALTY_AMOUNT` | 0 | Monto fijo por turno no show (o % de horas perdidas). |
| `SLA_DELIVERY_MARGIN_MINUTES` | 30 | Margen SLA antes de penalizar. |
| `SLA_PENALTY_PER_ORDER` | 500 | Monto fijo por pedido tarde. |
| `SHIFT_CHECK_IN_GRACE_MINUTES` | 15 | §5.11 N1 |
| `ASSIGNED_STALE_MINUTES` | 20 | §5.11 N4 |
| `POOL_AUTO_REASSIGN_ENABLED` | true | Reasignar pedidos abandonados |
| `POOL_ALLOW_SELF_ASSIGN` | false | Rider no “elige” PENDING en pool |
| `SHIFT_ATTENDANCE_MIN_PCT` | 80 | Facturar 100 % horas del slot (H3) |
| `DEFAULT_SLOT_DURATION_MINUTES` | 120 | Granularidad al crear slots |

---

## 13. Casos de prueba (del informe — REQ 7)

### 7.1 Cálculo de costo base y variable

- **Dado:** 3 comercios, α=0,5, `costo_total_pool = 600.000` (75 h × $8.000), entregas 150/75/25.
- **Esperado:** `equal_share = 100.000` c/u; dinámico según pesos 60 % / 30 % / 10 %; \(\sum\) comercios = 600.000.

### 7.2 Distribución al cierre

- **Dado:** liquidación semanal cerrada.
- **Esperado:** pantalla “Distribución por comercio” con base + variable + fee y totales; riders con detalle por local.

### 7.3 Historial

- **Dado:** liquidaciones cerradas previas.
- **Esperado:** listado exportable (CSV/PDF — fuera de MVP si hace falta).

---

## 14. Estado en el repositorio (marzo 2026)

| Ítem | Estado |
|------|--------|
| Modelo documentado (este archivo) | ✅ |
| Entidad `Liquidation` + `summary` (efectivo) | ✅ parcial |
| Cálculo honorario (solo horas) + reparto α comercios | ❌ |
| Slots granulares (`PoolShiftSlot`, `ShiftReservation`, cupos) | ❌ |
| Política pool sin rechazo / reassign automático | ❌ (reject UI legacy; sin reassign) |
| Penalizaciones / ajustes honorario | ❌ (solo `cash_settlement_blocked` operativo) |
| Log de disponibilidad para “tiempo de uso” | ❌ |
| Términos aceptados al `join-pool` | ❌ |
| REQ 7 costos por comercio en API/UI | ❌ |
| `PaymentType.LIQUIDATION_COMPENSATION` usado para honorarios | ❌ |
| Módulo web “Costos del servicio” | ❌ |
| Fee mensual plataforma | ❌ |

**Archivos relacionados hoy:** `LiquidationService`, `LiquidationController`, `PaymentService`, `OrderService` (efectivo, asignación), `Rider` (`available`, `vehicleType`), `PlanningProperties` (penalización **operativa** de carga, no económica).

---

## 15. Próximos pasos de implementación

1. Agregar campos de configuración en `Pool` (+ migración / `ddl-auto`).
2. Implementar `HonorarioService.compute` con política **H1** y honorario bruto/neto.
3. Extender cierre de liquidación para persistir snapshot (§8.4).
4. Fase 2: `PoolShiftSlot` + `ShiftReservation` + cupos + grilla en join-pool (§5.2–5.4).
5. `PoolAutoAssignmentService`: filtrar por booking en slot actual.
6. Mobile: elegir slots al unirse; check-in/out; quitar rechazo en flujo pool.
7. API: `POST .../shift-bookings`, cancel con antelación; reassign pedidos (§5.11).
8. `RiderHonorarioAdjustment` + reglas §6.
9. Términos + slots reservados al join (§5.12).
10. Endpoints §9 + web “Costos del servicio” + tests REQ 7 y §11.

---

## 16. Referencias cruzadas

- Informe académico: `Grupo04-2doCiclo (1).pdf` — § Propuesta (honorarios), REQ 6, REQ 7, casos de prueba 6.x y 7.x.
- `SPEC.md` — §7.5 Payment, §7.6 Liquidation, fase 7–8.
- `optimizador.md` — asignación, refill, penalización operativa de carga (≠ §6).
- `turnos-planificacion.md` — filtro por booking + check-in activo.
- `dinero-liquidacion.md` — efectivo, `close`, blocked.
- `pool-operativa.md` — auto-assign obligatorio.
- `guide.md` — índice de documentación.
- `TASK.md` — plan de ejecución.

---

*Última actualización: moto **solo $/h**; comercios reparten **α igual + (1−α) por uso**; **turnos granulares con cupo** y reserva al unirse al pool (§5).*
