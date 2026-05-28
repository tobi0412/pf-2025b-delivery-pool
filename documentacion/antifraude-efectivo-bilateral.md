# Antifraude de efectivo — rendición bilateral y compensación inter-comercio

Documento de diseño para el circuito completo de **efectivo en mano**, **rendición confirmada por el comercio** y **balance entre locales** al cierre de liquidación.

**Referencias del informe académico:**

- Fig. 4 — asignación condicionada a tope + rendición confirmada antes de seguir.
- REQ 5 — tope, indicación de dónde rendir, bloqueo por no rendición, compensación en liquidaciones.
- REQ 6 — saldos efectivo cobrado vs rendido; compensaciones aplicadas.
- Casos manuales **5.3**, **6.2**, **6.3**.
- User stories §5–§6.

**Estado:** diseño aprobado para implementación por fases (specs **020**, **021** y **022** planificada).  
**Código actual (mayo 2026):** rendición **unilateral** (`POST /api/payments/cash-settlement` → `CONFIRMED` inmediato); liquidación con totales agregados; `cash_compensation` solo a nivel **rider** en honorarios.

---

## 1. Problema que resuelve

En un pool cooperativo, una moto cobra pedidos de **varios comercios** pero puede rendir todo el efectivo en **un solo local**. Sin trazabilidad bilateral:

- El repartidor puede declarar “ya rendí” sin que el comercio confirme.
- El Comercio A no sabe si recuperó el efectivo de sus pedidos.
- El Comercio B recibe plata que económicamente corresponde a A.
- La liquidación semanal no muestra **quién debe a quién**.

El informe (Fig. 4) exige: superar tope → ir al local indicado → **confirmación del comercio** → recién asignar; si no rinde, bloqueo/fraude.

---

## 2. Principios de diseño

| Principio | Decisión |
|-----------|----------|
| Fuente de verdad | Backend valida transiciones; comercio confirma recepción física |
| Separación de flujos | Efectivo cliente ≠ honorario rider ≠ saldo inter-comercio (ver `dinero-liquidacion.md` §1) |
| Pagos reales | Transferencias entre comercios y admin ocurren **fuera del sistema** (CBU spec 017); el software **calcula y muestra** saldos |
| Rendición en ruta | Priorizar el **próximo comercio de retiro** de la ruta activa como punto de rendición |
| Idempotencia | Una rendición pendiente no puede duplicar baja de efectivo |
| Offline | Rendiciones **solo online** (coherente con informe § offline) |

---

## 3. Modelo contable (saldos positivos y negativos)

### 3.1 Tres capas de saldo

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. Rider — efectivo en mano (operativo, tiempo real)            │
│    rider.current_cash_amount                                    │
│    ↑ CASH_COLLECTED (por pedido)  ↓ CASH_SETTLED (confirmado)   │
├─────────────────────────────────────────────────────────────────┤
│ 2. Rendición — workflow bilateral (PENDING → CONFIRMED)         │
│    Payment type CASH_SETTLED + status                           │
├─────────────────────────────────────────────────────────────────┤
│ 3. Comercio — balance del período (al cierre de liquidación)      │
│    origin vs destino físico de efectivo                         │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Balance por comercio en un período

Para cada comercio `B` del pool, en `[period_start, period_end]`:

| Métrica | Cálculo | Significado |
|---------|---------|-------------|
| **Cobrado por mis pedidos** (`cash_origin`) | Σ `CASH_COLLECTED` donde `payment.business_id` = comercio del pedido | Lo que la moto cobró al cliente **en nombre de B** |
| **Recibido físicamente** (`cash_destination`) | Σ `CASH_SETTLED` **CONFIRMED** donde `payment.business_id` = local donde se rindió | Efectivo que entró en caja de B |
| **Balance neto** (`net_balance`) | `cash_destination − cash_origin` | Positivo = B retuvo más de lo propio; negativo = B no recuperó lo suyo |

**Interpretación para la UI de liquidación:**

| `net_balance` | Mensaje al comercio |
|---------------|---------------------|
| **> 0** (saldo positivo) | “Recibiste $X de más respecto a tus pedidos. Debes transferir $X al administrador del pool.” |
| **< 0** (saldo negativo) | “Te faltan $X de efectivo de tus pedidos cobrados por las motos. El administrador te compensará $X.” |
| **= 0** | “Balance de efectivo equilibrado en el período.” |

### 3.3 Rol del administrador del pool (hub)

Flujo operativo acordado (fuera del MVP de pasarela):

1. Cada comercio ve su **net_balance** al cerrar la liquidación.
2. Comercios con saldo **positivo** transfieren al admin (CBU del admin — ya expuesto en spec 017).
3. El admin redistribuye a comercios con saldo **negativo** (usando CBU de cada uno).
4. El sistema **no ejecuta** transferencias bancarias; registra el cálculo y opcionalmente marca “compensación informada” como acuse manual (fase futura).

#### 3.3.1 Fase planificada — ciclo diario con comprobantes (spec 022)

Extensión acordada para cerrar el circuito operativo sin pasarela:

| Paso | Actor | Acción |
|------|-------|--------|
| 1 | Sistema | A la **hora configurable** del pool, cierra el ciclo del día y calcula balances (misma lógica que §3.2). |
| 2 | Comercio (saldo +) | Transfiere al **CBU/alias del admin** el monto indicado y **sube comprobante** en la web. |
| 3 | Admin | **Valida o rechaza** cada comprobante entrante. |
| 4 | Admin | Transfiere a comercios con saldo **−** y **sube comprobante** de cada pago saliente. |
| 5 | Comercios (saldo −) | Ven acuse / descargan comprobante de lo recibido. |

Detalle técnico: [`specs/022-compensacion-diaria-comprobantes.md`](../specs/022-compensacion-diaria-comprobantes.md).

### 3.4 Ejemplo numérico (caso 6.2 del informe)

| Evento | Comercio origen | Comercio destino | Monto |
|--------|-----------------|------------------|-------|
| Entrega pedido #1 | A | — | $6.000 cobrados |
| Entrega pedido #2 | A | — | $4.000 cobrados |
| Rendición confirmada | — | B | $10.000 |

Balances del período:

- **Comercio A:** origin $10.000, destination $0 → **net = −$10.000** (le deben).
- **Comercio B:** origin $0, destination $10.000 → **net = +$10.000** (debe transferir al admin).

La pantalla de liquidación muestra la matriz y las instrucciones de pago.

### 3.5 Relación con `cash_compensation` del rider

Hoy `HonorarioService` descuenta al rider `collected − settled` en honorarios netos. Con rendición bilateral:

- Solo entran en `settled` los pagos **CONFIRMED**.
- Rendiciones **REJECTED** no bajan efectivo en mano → el rider sigue bloqueado operativamente si corresponde.
- El balance **inter-comercio** es independiente del descuento al rider; ambos pueden coexistir en la misma liquidación.

---

## 4. Flujo bilateral de rendición

### 4.1 Estados

Extender uso de `PaymentStatus` en pagos `CASH_SETTLED`:

| Estado | Efecto en `rider.current_cash_amount` | Efecto en balance comercio |
|--------|--------------------------------------|----------------------------|
| `PENDING` | **Sin cambio** (reserva lógica del monto) | Sin impacto hasta confirmar |
| `CONFIRMED` | **Resta** monto | Suma en `cash_destination` del comercio receptor |
| `REJECTED` | Sin cambio | Sin impacto; queda auditoría |
| `EXPIRED` (opcional) | Sin cambio | Admin puede revisar |

Campos adicionales sugeridos en `Payment` (o entidad `CashSettlement` 1:1):

- `requested_at`, `confirmed_at`, `rejected_at`
- `confirmed_by_business_user_id` (nullable)
- `rejection_reason` (nullable)
- `suggested_business_id` — comercio que el sistema indicó rendir
- `source` — `RIDER_INITIATED` | `SYSTEM_FORCED` (tope alcanzado)

### 4.2 Secuencia

```mermaid
sequenceDiagram
    participant R as Rider (mobile)
    participant API as Backend
    participant C as Comercio (web)
    participant N as Notificaciones

    R->>API: POST cash-settlement (amount, business_id)
    API->>API: Valida tope reservado, crea PENDING
    API->>N: Push/email al comercio receptor
    C->>API: GET pending settlements
    alt Confirma
        C->>API: POST .../confirm
        API->>API: CONFIRMED, baja current_cash_amount
        API->>N: Push al rider "Rendición confirmada"
    else Rechaza
        C->>API: POST .../reject + motivo
        API->>API: REJECTED, mantiene efectivo en mano
        API->>N: Push al rider + alerta admin
    end
```

### 4.3 Reglas de negocio

1. **Un rider no puede tener** más de una rendición `PENDING` simultánea (o se suma en una sola solicitud).
2. Monto `PENDING` + `CONFIRMED` del período no puede exceder `current_cash_amount` disponible al crear.
3. Al superar tope configurado, el optimizador **excluye** al rider (ya existe); además la app **obliga** flujo de rendición antes de mostrar nuevos pedidos CASH.
4. Rendición `PENDING` > N horas → notificación admin; opcional auto-`EXPIRED` (configurable).
5. Comercio solo confirma/rechaza rendiciones donde `business_id` es el suyo y pertenece al mismo pool.
6. Si comercio **rechaza** repetidamente sin causa → admin interviene; posible `cash_settlement_blocked` automático (spec 020 fase C).

---

## 5. Rendición en el próximo local de la ruta

### 5.1 Objetivo (informe + operación real)

Idealmente la moto deja el efectivo en el **local donde va a retirar el próximo pedido**, minimizando desvíos y alineando la logística con la ruta.

### 5.2 Algoritmo de sugerencia (`SettlementSuggestionService`)

Prioridad de candidatos:

| Prioridad | Criterio | Fuente |
|-----------|----------|--------|
| 1 | Comercio del **próximo pedido activo** en ruta (`ASSIGNED` / `IN_TRAVEL`, orden por planning o ETA) | `Order` + rider activo |
| 2 | Comercio con **mayor `cash_origin` pendiente** de recuperar (Σ collected − settled at that business as origin) | Pagos del rider |
| 3 | Comercio **más cercano** con pedidos pendientes en pool | Geoapify / distancia |
| 4 | Fallback: comercio admin del pool | `Pool.admin_business_id` |

Respuesta API: `GET /api/riders/me/settlement-suggestion` → `{ suggested_business_id, reason, distance_m?, active_order_id? }`.

### 5.3 Modo de enforcement (por fase)

| Fase | Comportamiento |
|------|----------------|
| **B1 — Sugerencia** | Mobile preselecciona comercio sugerido; rider puede cambiar con advertencia |
| **B2 — Restricción blanda** | ~~Si elige otro comercio, confirmación extra~~ **Reemplazado por B3 (mayo 2026)** |
| **B3 — Obligatorio** | `POST cash-settlement` rechaza `business_id` distinto del sugerido (salvo `ROLE_ADMIN`) — **implementado** |

Recomendación MVP: **B3** activo desde mayo 2026; el rider solo puede rendir en el comercio indicado.

### 5.4 Integración con asignación (Fig. 4)

**Comportamiento implementado (spec 023, mayo 2026):**

1. Al superar tope, el rider entra en **SETTLEMENT_DUE**: se persiste comercio sugerido (`settlement_due_business_id`) y deadline (`settlement_due_deadline_at`, default 2 h; override por pool vía `settlement_grace_hours`).
2. Durante la gracia, el optimizador **permite** pedidos **CASH** con pickup en el comercio due (aunque el saldo supere el tope); **rechaza** CASH con pickup en otro comercio (`settlement_due_wrong_pickup`).
3. Al retirar en el comercio due, la API y mobile exigen rendición **PENDING** o **CONFIRMED** reciente (gate `IN_TRAVEL`) si el saldo sigue ≥ tope.
4. App muestra banner: **“Rendí en {comercio} al próximo retiro · quedan {countdown}”** y `guardCashAction` alineado con la API.
5. Si vence el deadline sin regularizar → `cash_settlement_blocked` + reassign de pedidos CASH `ASSIGNED` sin pickup (`SettlementGraceScheduler`).
6. Tras confirmación del comercio (saldo bajo tope), el rider vuelve al planning normal.

Con `app.cash-settlement.grace-enabled=false`, se mantiene el comportamiento legacy (exclusión CASH inmediata por `cash_limit`).

---

## 6. UI — qué debe verse claro

### 6.1 Mobile (repartidor)

| Pantalla / componente | Contenido |
|----------------------|-----------|
| Barra de efectivo (existente) | `$actual / $tope` + estado bloqueado |
| Banner tope alcanzado | “Rendí en **{comercio sugerido}**” + botón ir a rendición |
| Modal rendición | Comercio preseleccionado (sugerido), monto, estado **Pendiente de confirmación** |
| Lista rendiciones | Historial: pendiente / confirmada / rechazada |

### 6.2 Web — comercio

| Pantalla | Contenido |
|----------|-----------|
| Bandeja **Rendiciones pendientes** | Rider, monto, hora, confirmar / rechazar |
| Detalle liquidación (su comercio) | `cash_origin`, `cash_destination`, **net_balance**, texto “Debes pagar” / “Te deben” |

### 6.3 Web — administrador del pool

| Pantalla | Contenido |
|----------|-----------|
| **Motos / efectivo** (roster extendido) | Efectivo en mano, tope, bloqueado, rendición pendiente |
| Liquidación → **Balance entre comercios** | Tabla matriz (ver §6.4) |
| Liquidación → **Resumen admin** | Total a recibir de comercios (+), total a pagar (−), cuadre = 0 |

### 6.4 Matriz de compensación (mock)

Período: Semana 45 · Pool Centro

| Comercio | Cobrado (origen) | Recibido (destino) | Balance | Acción |
|----------|------------------|--------------------|---------|--------|
| Café A | $10.000 | $0 | **−$10.000** | Admin te transfiere $10.000 |
| Bar B | $2.000 | $10.000 | **+$8.000** | Transferí $8.000 al admin |
| Admin (hub) | — | — | **$0** | Recibe $8.000, paga $10.000 → faltante $2.000 cubierto por ajuste rider u otro canal |

*(El cuadre global del pool debe cerrar en cero si todo el efectivo cobrado fue rendido y confirmado.)*

---

## 7. Liquidación — integración al cierre

Al `POST /api/liquidations/{id}/close`:

1. Calcular `BusinessCashBalanceLine[]` por comercio del pool (solo pagos del período, `CASH_SETTLED` confirmados).
2. Persistir en snapshot de liquidación (`cash_balance_snapshot` JSON) — inmutable como honorarios.
3. Exponer `GET /api/liquidations/{id}/cash-balances` para web.
4. Incluir resumen en email de liquidación cerrada (spec 016) — opcional fase 021.

**Pendientes `PENDING` al cierre:** no cuentan como rendidos; aparecen en alerta admin; pueden bloquear cierre configurable (recomendado: warning, no hard block en v1).

---

## 8. Bloqueo y fraude (caso 5.3)

| Trigger | Acción |
|---------|--------|
| Rendición rechazada sin reintento exitoso en X h | Flag `cash_settlement_blocked` |
| `current_cash_amount` ≥ tope | Gracia en comercio sugerido ([023](../specs/023-rendicion-gracia-en-proximo-local.md)): `SETTLEMENT_DUE` + assign CASH solo al due business → bloqueo + reassign si vence deadline. Con `grace-enabled=false`, exclusión CASH inmediata (`cash_limit`). |
| Admin manual | Desbloquear / marcar fraude (auditoría) |

El rider bloqueado: sin assign, sin honorario en cierre (regla existente `dinero-liquidacion.md` §5).

---

## 9. Plan de implementación por fases

| Fase | Spec | Entregable principal | Depende de |
|------|------|----------------------|------------|
| **A** | [020](../specs/020-antifraude-rendicion-bilateral.md) | Rendición bilateral PENDING/CONFIRMED/REJECTED + bandejas UI | Payment existente |
| **B** | [021](../specs/021-rendicion-proximo-local-y-saldos.md) | Sugerencia próximo local + enforcement blando | 020, planning |
| **C** | 021 § fase C | Matriz saldos inter-comercio en liquidación + UI “cuánto deben pagar” | 020 |
| **D** | Futuro | Auto-bloqueo fraude, export CSV balances, strict mode pool | 020–C |

**Orden obligatorio:** 020 → 021 (A antes que B/C).

---

## 10. Fuera de alcance (v1)

- Pasarela bancaria / débito automático entre comercios.
- Conciliación OCR de comprobantes de transferencia.
- Rendición offline (explícitamente excluida).
- Edición retroactiva de rendiciones confirmadas (solo ajuste admin auditado en período siguiente).

---

## 11. Referencias de código actuales

| Área | Archivo |
|------|---------|
| Rendición unilateral | `PaymentService.settleCash` |
| Cobro en entrega | `PaymentService.applyCashCollectionOnDelivery` |
| Compensación rider | `HonorarioService` → `cash_compensation` |
| Summary liquidación | `LiquidationSummaryDTO` (totales agregados) |
| Mobile rendición | `ModalLiquidarEfectivo.tsx` |
| Bloqueo assign | `OrderService`, `PoolPlanningContextBuilder` |

---

## 12. Verificación de trazabilidad con el informe

| Requerimiento informe | Cubierto por |
|-----------------------|--------------|
| Fig. 4 — confirmación comercio antes de seguir | Fase A (020) |
| REQ 5 — indicar dónde rendir | Fase B (021) |
| REQ 6 — compensaciones aplicadas | Fase C (021) + **workflow diario (022 planificado)** |
| Caso 6.2 — saldos por comercio | Fase C (021) + comprobantes (022) |
| Caso 5.3 — bloqueo por rendiciones | Fase A + D |
| User story §6 — visualizar cuánto recibió/rindió cada repartidor | Fases A + C |

---

*Documento de diseño — mayo 2026. Implementación en specs 020 y 021; spec 022 planifica compensación diaria con comprobantes.*
