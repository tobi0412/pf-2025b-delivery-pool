# Modelo de Costos — DeliveryPool

**Referencia:** *Plataforma Inteligente de Optimización de Delivery Cooperativo con Sistema Antifraude para Pagos en Efectivo* — Grupo 04, ITBA, 2025.  
**Complementa:** REQ 5 (efectivo), REQ 6 (liquidaciones), REQ 7 (costos del servicio).  
**Documentación técnica:** [`honorario.md`](./honorario.md), [`dinero-liquidacion.md`](./dinero-liquidacion.md), [`turnos-planificacion.md`](./turnos-planificacion.md).

---

## 1. Objetivo y alcance

El modelo de costos de DeliveryPool describe **cómo se originan, miden, reparten y cierran** los flujos monetarios del ecosistema cooperativo. Su propósito es triple:

1. **Transparencia** entre comercios, repartidores y administrador del pool.
2. **Equidad** en la distribución del costo logístico compartido.
3. **Auditabilidad** mediante liquidaciones periódicas con snapshot inmutable al cierre.

El modelo **no** sustituye la contabilidad comercial del negocio (ventas, IVA, nómina propia). Se limita al **costo de la flota compartida**, al **manejo trazable del efectivo de pedidos** y, en la visión de producto, a un **costo operativo de plataforma** acotado a gastos reales de infraestructura.

---

## 2. Actores y flujos monetarios

En el sistema conviven **cuatro circuitos** que no deben confundirse (los tres primeros son independientes del honorario de flota; el cuarto es el costo operativo de la plataforma):

| Flujo | Origen → destino | Qué representa | Registro en sistema |
|-------|------------------|----------------|---------------------|
| **Pago del pedido** | Cliente → repartidor (efectivo) o cliente ↔ comercio (transferencia) | Valor comercial del pedido | `Order.amount`, `payment_method`, evento `CASH_COLLECTED` |
| **Rendición de efectivo** | Repartidor → comercio | Devolución del efectivo cobrado al local | `CASH_SETTLED`, confirmación bilateral (`PENDING` → `CONFIRMED`) |
| **Honorario de flota** | Comercios del pool → repartidor | Compensación por tiempo de servicio en turnos cumplidos | Cálculo en cierre de liquidación (`RiderPaySnapshot`) |
| **Costo operativo de plataforma** | Comercios del pool → operación del sistema | Infraestructura y uso medido (pedidos, entregas, planificación) | `platform_fee_period`, `platform_usage` en snapshot |

**Principio rector:** el honorario del repartidor **no es** el `Order.amount`. El repartidor cobra por **horas de servicio**; el monto del pedido pertenece al circuito comercial cliente–comercio y solo transita por el repartidor cuando el pago es en efectivo.

```
┌─────────────┐     efectivo/transferencia      ┌─────────────┐
│   Cliente   │ ──────────────────────────────► │  Comercio   │
└─────────────┘         (transferencia          └──────▲──────┘
       │               fuera del sistema)              │
       │ efectivo                                      │ rendición
       ▼                                               │ confirmada
┌─────────────┐                                        │
│ Repartidor  │ ─────────────────────────────────────┘
└──────▲──────┘
       │ honorario (horas × tarifa)
       │
┌──────┴──────────────────────────────────────────────┐
│              Pool (comercios adheridos)               │
│  costo_flota: reparto α igual + (1−α) por entregas   │
│  + platform_fee: automático por uso (§6), igualitario│
└───────────────────────────────────────────────────────┘
```

---

## 3. Costo del repartidor (honorario)

### 3.1 Base de cálculo

El repartidor de flota recibe un **honorario horario único** para todos los tipos de vehículo (`pool.hourly_rate`, expresado en ARS/hora). La unidad de medida es la **hora facturable** en slots de turno cumplidos, no la cantidad de pedidos entregados.

\[
H_r^{\text{bruto}} = \text{tarifa\_hora} \times \text{horas\_facturables}_r
\]

\[
H_r^{\text{neto}} = H_r^{\text{bruto}} - P_r + B_r - C_r^{\text{efectivo}}
\]

| Símbolo | Significado |
|---------|-------------|
| \(H_r^{\text{bruto}}\) | Honorario bruto del repartidor \(r\) en el período |
| \(\text{horas\_facturables}_r\) | Suma de horas de slots reservados y cumplidos (política **H1**) |
| \(P_r\) | Penalizaciones por incumplimiento (no-show, cancelación tardía, etc.) |
| \(B_r\) | Bonificaciones manuales o automáticas (si aplican) |
| \(C_r^{\text{efectivo}}\) | Compensación por faltante de rendición de efectivo |

**Regla operativa central:** un turno cumplido (check-in válido en el slot reservado) genera horas facturables **aunque no se haya asignado ningún pedido** en ese intervalo. Esto incentiva la disponibilidad de flota en franjas críticas (almuerzo, cena) sin obligar a los comercios a internalizar individualmente el costo del standby: ese costo se socializa mediante el tramo igualitario del reparto (§4).

### 3.2 Medición de horas facturables

Las horas se derivan de la intersección entre:

- **Horas planificadas:** duración del slot (`PoolShiftSlot.end − start`).
- **Presencia válida:** intervalo entre `checked_in_at` y `checked_out_at`, acotado al slot.

En el MVP vigente se aplica la política **H1** (horas del slot cumplido). Ausencia de check-in implica **cero horas** facturables para ese slot (no-show).

### 3.3 Ajustes al honorario neto

| Mecanismo | Efecto económico | Efecto operativo |
|-----------|-------------------|------------------|
| **Penalización** (\(P_r\)) | Descuento sobre el honorario | No bloquea necesariamente nuevas asignaciones |
| **Compensación por faltante** (\(C_r^{\text{efectivo}}\)) | Descuento por rendición incomprobada | Un solo canal por hecho (evita doble descuento) |
| **`cash_settlement_blocked`** | Honorario de horas **no liquidable** hasta regularizar | Bloquea asignaciones y pago de horas |

El canal de pago físico al repartidor (transferencia bancaria al CBU registrado, efectivo del administrador del pool, etc.) queda como **proceso operativo externo al MVP**: el sistema **calcula, registra y expone** montos al cierre; no ejecuta conciliación bancaria.

---

## 4. Costo total del pool y reparto entre comercios (REQ 7)

### 4.1 Costo agregado del período

Los comercios adheridos no pagan “por pedido al repartidor” de forma directa. Financian en conjunto el costo del período:

\[
\text{costo\_total\_periodo} = \text{costo\_flota} + \text{fee\_plataforma\_periodo}
\]

\[
\text{costo\_flota} = \sum_{r \in \text{flota}} H_r^{\text{bruto}}
\]

El **costo logístico** (`costo_flota`) se reparte con α + tramo dinámico. El **costo operativo de plataforma** se calcula automáticamente por uso y se suma en **partes iguales** por comercio (`platform_fee` en el snapshot).

### 4.2 Reparto dual del costo logístico: tramo igualitario + tramo dinámico

El reparto del costo de flota materializa la propuesta académica de **“tarifa base compartida + parte variable según uso”** mediante un parámetro configurable del pool:

\[
\alpha = \texttt{pool\_cost\_equal\_share\_ratio} \quad (\text{ej.: } 0{,}5)
\]

\[
\text{tramo\_igual} = \alpha \cdot \text{costo\_flota}
\]

\[
\text{tramo\_dinámico} = (1 - \alpha) \cdot \text{costo\_flota}
\]

**Parte igualitaria** (costo base compartido):

\[
\text{equal\_share}_b = \frac{\text{tramo\_igual}}{|\text{comercios activos}|}
\]

**Parte dinámica** (variable por uso del comercio \(b\)):

\[
\text{peso}_b = \frac{u_b}{\sum_{b'} u_{b'}}
\qquad
\text{dynamic\_share}_b = \text{tramo\_dinámico} \cdot \text{peso}_b
\]

\[
\text{platform\_fee}_b = \frac{\text{fee\_plataforma\_periodo}}{|\text{comercios activos}|}
\]

\[
\text{costo\_comercio}_b = \text{equal\_share}_b + \text{dynamic\_share}_b + \text{platform\_fee}_b
\]

**Métrica de uso en el MVP:** \(u_b = n_b\), cantidad de pedidos en estado `DELIVERED` del comercio \(b\) dentro del período, con `delivered_at` acotado a `[period_start, period_end]`.

| Aspecto | Visión del informe | Implementación MVP | Justificación |
|---------|-------------------|-------------------|---------------|
| Costo base compartido | Igual entre comercios adheridos | Tramo α repartido en partes iguales | Alineado |
| Parte variable | Según uso de repartidores | Según **cantidad de entregas** \(n_b\) | Proxy observable y auditable del uso; evita disputas de atribución horaria |
| Pago al repartidor | Por tiempo de servicio | Horas × tarifa (§3) | Alineado; el pedido impacta el reparto entre comercios, no la tarifa horaria |

**Verificación:** \(\sum_b \text{costo\_comercio}_b = \text{costo\_flota} + \text{fee\_plataforma\_periodo}\) (salvo redondeos controlados; caso de prueba T-B20).

### 4.3 Ejemplo numérico (caso REQ 7.1)

**Datos:** pool con 2 comercios activos (A, B), \(\alpha = 0{,}5\), `costo_flota = $400.000`, entregas del período \(n_A = 100\), \(n_B = 50\). Período semanal de 7 días; uso de plataforma: 150 pedidos creados, 150 entregas, 20 runs de planificación. Tarifas de sistema (ej.): infra $15.000/mes prorrateada, $25/pedido, $40/entrega, $15/planning.

**Costo logístico (flota):**

| Tramo | Cálculo | Monto |
|-------|---------|-------|
| Igualitario (50 %) | \(0{,}5 \times 400.000 = 200.000\) → \(200.000 / 2\) | $100.000 c/u |
| Dinámico (50 %) | \(200.000\) proporcional a \(100 : 50\) | A: $133.333 — B: $66.667 |

| Comercio | Equal share | Dynamic share | Subtotal flota |
|----------|-------------|---------------|----------------|
| A | 100.000 | 133.333 | **233.333** |
| B | 100.000 | 66.667 | **166.667** |
| **Σ** | 200.000 | 200.000 | **400.000** |

**Costo operativo de plataforma (automático):**

| Componente | Cálculo | Monto |
|------------|---------|-------|
| Infra base | \(15.000 \times 7/30\) | 3.500 |
| Pedidos | \(150 \times 25\) | 3.750 |
| Entregas | \(150 \times 40\) | 6.000 |
| Planificación | \(20 \times 15\) | 300 |
| **Total período** | | **13.550** |

Reparto plataforma: \(13.550 / 2 =\) **$6.775** por comercio (`platform_fee`).

| Comercio | Flota | Plataforma | **Total período** |
|----------|-------|------------|-------------------|
| A | 233.333 | 6.775 | **240.108** |
| B | 166.667 | 6.775 | **173.442** |
| **Σ** | 400.000 | 13.550 | **413.550** |

Si un comercio registra \(n_b = 0\), mantiene su `equal_share` pero recibe `dynamic_share = 0`; igual paga su `platform_fee` (el uso de plataforma es compartido por el pool, no proporcional a entregas).

---

## 5. Liquidación como unidad de cierre contable

### 5.1 Período y disparador

| Parámetro | Decisión |
|-----------|----------|
| Granularidad | **Semanal** (calendario fijo por pool) |
| Disparador de cálculo | `POST /api/liquidations/{id}/close` o cierre automático (`LiquidationPeriodScheduler`) |
| Persistencia | Snapshot inmutable (`RiderPaySnapshot`, `cash_balance_snapshot`) |
| Reapertura | No contemplada en MVP; ajustes posteriores → período siguiente o acción manual auditada |

### 5.2 Contenido de la liquidación cerrada

Al cierre, cada actor consulta:

- **Comercio:** `equal_share`, `dynamic_share`, `platform_fee`, `total_cost`; desglose `platform_usage`; resumen de efectivo cobrado/rendido; balance inter-comercio (origen/destino de rendiciones).
- **Repartidor:** horas facturadas, tarifa, honorario bruto/neto, penalizaciones y compensaciones aplicadas.
- **Administrador del pool:** matriz de saldos de efectivo entre comercios; reconciliación \(\sum_b \text{costo\_comercio}_b \approx \text{costo\_total\_periodo}\) (= `fleet_total_cost` + `platform_fee_period`).

### 5.3 Efectivo y honorarios en el mismo período

La liquidación integra **ambos ejes** sin mezclarlos contablemente:

1. **Eje honorarios:** costo de flota repartido entre comercios (§4.2).
2. **Eje plataforma:** costo operativo automático por uso, repartido en partes iguales (§6).
3. **Eje efectivo:** trazabilidad de cobros (`CASH_COLLECTED`) y rendiciones (`CASH_SETTLED` confirmadas); faltantes descontados del honorario neto del repartidor responsable.

Cuando la moto cobra pedidos del comercio A pero rinde en el comercio B, al cierre se calcula el **balance neto inter-comercio** (`cash_origin`, `cash_destination`). Los pagos compensatorios entre comercios y administrador se registran como obligaciones del snapshot; la ejecución bancaria utiliza CBU configurados (spec 017) y permanece fuera del alcance de pasarela de pagos.

---

## 6. Costo de plataforma

La propuesta del informe contempla recuperar los **costos operativos reales** del servicio (infraestructura, servicios gestionados, notificaciones), sin margen extractivo tipo marketplace. En la implementación, el monto combina un **componente fijo prorrateado** (infra por pool) con **componentes variables** proporcionales al uso medido en el período (§6.2).

### 6.1 Componentes estimables del costo operativo

| Componente | Rol en arquitectura | Naturaleza del costo |
|------------|--------------------|-----------------------|
| **AWS ECS Fargate** | Backend (Spring Boot) y panel web (Next.js) | Compute variable por tarea/hora |
| **Application Load Balancer** | Exposición unificada API + web | Costo fijo + LCU |
| **Amazon ECR** | Registro de imágenes Docker | Almacenamiento + transferencia |
| **Amazon S3** | Comprobantes de compensación diaria (spec 022) | Almacenamiento privado versionado |
| **Supabase** | PostgreSQL, Auth, Realtime | Plan gestionado por proyecto |
| **Geoapify** (opcional) | Geocodificación al crear pedido | Costo por request |
| **SMTP / push** | Notificaciones email y móvil | Costo marginal por volumen |

La arquitectura híbrida **AWS + Supabase** prioriza simplicidad operativa para un MVP académico frente a un despliegue full-AWS con RDS, Cognito y ElastiCache, reduciendo costos fijos de operación y tiempo de puesta en marcha (`SPEC.md` §2.3).

### 6.2 Modelo de recupero e implementación

El costo operativo **no lo configura el admin del pool**. Lo calcula la plataforma al cerrar la liquidación según **uso medido** en el período y **tarifas del sistema** (`app.platform-fee.*`):

\[
\text{fee\_plataforma\_periodo} =
\underbrace{\text{infra\_base\_per\_pool} \times \frac{\text{días}}{30}}_{\text{AWS, Supabase, ALB, etc.}}
+ n_{\text{pedidos\_creados}} \times \text{tarifa\_pedido}
+ n_{\text{entregas}} \times \text{tarifa\_entrega}
+ n_{\text{planificaciones}} \times \text{tarifa\_planning}
\]

| Métrica | Fuente en el sistema | Costo que proxy |
|---------|---------------------|-----------------|
| Infra base prorrateada | Tarifa mensual por pool (config plataforma) | Compute, BD, auth, realtime |
| Pedidos creados | `orders.creation_date` en el período | Geocodificación, persistencia |
| Entregas | `orders DELIVERED` en el período | Planificación, tracking, cómputo |
| Runs de planificación | `planning_run_snapshots` en el período | Geoapify / optimizador |

Reparto entre comercios (igualitario):

\[
\text{platform\_fee}_b = \frac{\text{fee\_plataforma\_periodo}}{|\text{comercios activos}|}
\]

El snapshot expone el desglose en `platform_usage` (componentes por rubro). Las tarifas unitarias representan el **costo marginal estimado** de cada operación; no son comisión sobre ventas.

Persistencia: `fleet_total_cost`, `platform_fee_period`, `platform_usage`, `platform_fee` por comercio; API `GET /api/liquidations/{id}/costos-comercio`. Motor: `PlatformUsageFeeService` + `RiderPayService`.

---

## 7. Comparación con modelos de mercado

| Dimensión | Plataformas centralizadas (PedidosYa, Rappi, etc.) | DeliveryPool (modelo cooperativo) |
|-----------|---------------------------------------------------|-----------------------------------|
| Estructura de costo | Comisión **20–35 %** sobre valor del pedido | Costo logístico (flota) + **costo operativo automático** por uso de plataforma |
| Reparto del riesgo de flota | Externalizado al repartidor / plataforma | **Socializado** entre comercios (tramo α) + atribución por uso (tramo \(1-\alpha\)) |
| Standby de repartidores | No transparente para el comercio | Explícito vía horas facturables y tramo igualitario |
| Efectivo | Trazabilidad limitada para el comercio | Registro, topes, rendición bilateral y compensación en liquidación |
| Control del canal | Mediado por plataforma | Relación directa cliente–comercio; la app gestiona solo logística y cobro en efectivo |

La ventaja económica para comercios pequeños proviene de **compartir flota** (menor costo unitario de entrega) y de un esquema de reparto **proporcional al uso real** en lugar de una comisión fija sobre ventas.

---

## 8. Parámetros configurables del modelo

| Parámetro | Nivel | Valor típico / default MVP |
|-----------|-------|---------------------------|
| `hourly_rate` | Pool | Definido al crear/configurar el pool (ej. $8.000 ARS/h) |
| `pool_cost_equal_share_ratio` (α) | Pool | 0,5 (50 % igual / 50 % dinámico) |
| Métrica de uso \(u_b\) | Pool | \(n_b\) = pedidos `DELIVERED` |
| Período de liquidación | Pool / sistema | Semanal |
| `cash_limit_default` | Pool | Tope de efectivo en poder del repartidor |
| Política de horas | Sistema | H1 (slot cumplido) |
| Penalizaciones | Pool / sistema | Tabla en spec 012 |
| `app.platform-fee.monthly-infra-base-per-pool` | Plataforma | $15.000 ARS/mes por pool (prorrateo días/30) |
| `app.platform-fee.rate-per-order-created` | Plataforma | $25 ARS por pedido creado en el período |
| `app.platform-fee.rate-per-delivery` | Plataforma | $40 ARS por entrega `DELIVERED` |
| `app.platform-fee.rate-per-planning-run` | Plataforma | $15 ARS por run en `planning_run_snapshots` |

Las tarifas de plataforma **no las configura el admin del pool**; se definen a nivel sistema (`application.properties` / variables de entorno) y representan costos marginales estimados, no comisiones sobre ventas.

---

## 9. Trazabilidad, auditoría y casos de prueba

El modelo se valida mediante:

- **REQ 7.1:** cálculo de costo base + variable con desglose por comercio (`RiderPayReq71IntegrationTest`).
- **REQ 7.2:** distribución al cierre con UI web y API de liquidación cerrada.
- **Platform fee:** cálculo automático por uso (`RiderPayPlatformFeeIntegrationTest`).
- **REQ 6.x:** integración de efectivo, compensaciones y balances inter-comercio en el mismo período.
- **Casos borde documentados:** comercio sin entregas (B1), redondeo con 3 comercios (T-B20), límites de `period_end` (T-B6), reasignación y atribución de \(n_b\) (T-B48).

Cada liquidación cerrada constituye un **documento contable-operativo** reproducible: recalcular a partir del snapshot debe arrojar los mismos montos (idempotencia en cierre, caso B21).

---

## 10. Decisiones de implementación relevantes para la defensa

| Tema en el informe | Comportamiento del sistema | Nota |
|-------------------|---------------------------|------|
| Liquidaciones diarias o semanales | Solo **semanal** | Simplifica operación y reduce overhead administrativo |
| Costo operativo de plataforma | **Automático** por uso en el período | Tarifas en `app.platform-fee.*`; reparto igualitario entre comercios |
| Pasarela de pagos de honorarios | Cálculo en sistema; **transferencia fuera** | CBU admin + CBU por rider |
| Fee extractivo de plataforma | **Explícitamente excluido** | Solo recupero de costos operativos |
| Variable “por tiempo de uso” en comercios | Implementada como **\(n_b\)** entregas | Proxy de uso; el tiempo se refleja en \(H_r\) del repartidor |

---

## 11. Referencias cruzadas

- Motor de cálculo: `RiderPayService`, `PlatformUsageFeeService`, `LiquidationClosingService`.
- API: `GET /api/liquidations/{id}/costos-comercio`, `GET /api/liquidations/{id}/honorarios` (vista `RiderPayPreviewDTO`).
- Diseño detallado y casos borde: [`honorario.md`](./honorario.md).
- Flujos de efectivo: [`dinero-liquidacion.md`](./dinero-liquidacion.md), [`antifraude-efectivo-bilateral.md`](./antifraude-efectivo-bilateral.md).
- Cobertura REQ → código: [`informe-alcance.md`](./informe-alcance.md).

---

## Notas para integrar al informe principal

1. **Ubicación sugerida:** después de REQ 7 / casos de prueba 7.x, o como subsección de *Propuesta* ampliada (*Modelo económico cooperativo*).
2. **Figura recomendada:** diagrama de los cuatro flujos (§2) + tabla del ejemplo numérico (§4.3).
3. **Ajuste editorial en § Propuesta:** conviene aclarar que la “parte variable según uso” se materializa en el MVP como **proporción de entregas completadas** (\(n_b\)), mientras el repartidor cobra por **horas de turno**, coherente con turnos granulares y standby socializado.
4. **Costo de plataforma:** §6 describe infraestructura (AWS + Supabase + Geoapify) y la fórmula automática por uso; el ejemplo integrado está en §4.3.
