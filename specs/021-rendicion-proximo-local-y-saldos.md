# Spec 021 — Próximo local de rendición y saldos inter-comercio

**Estado:** ✅ implementado  
**Docs:** [`antifraude-efectivo-bilateral.md`](../documentacion/antifraude-efectivo-bilateral.md), REQ 5–6, casos **6.2**, **6.3**

## Objetivo

1. Indicar al repartidor **dónde rendir** (próximo comercio de retiro en ruta).
2. Al cerrar liquidación, calcular y mostrar **saldos positivos/negativos** por comercio: quién debe transferir al admin y quién debe recibir compensación.

## Prerrequisitos

- Spec **020** (rendición bilateral — solo `CONFIRMED` cuenta en balances).
- Spec **010–011** (liquidación y UI web).
- Planning / pedidos activos del rider.

## Alcance por fases

| Fase | Contenido | Obligatoria para cerrar spec |
|------|-----------|------------------------------|
| **A** | API sugerencia próximo local + mobile/web UX | **Sí** |
| **B** | Cálculo balances inter-comercio + snapshot al cierre | **Sí** |
| **C** | UI liquidación “cuánto deben pagar” (matriz clara) | **Sí** |

---

## Fase A — Sugerencia de próximo local

### Backend — `SettlementSuggestionService`

```
GET /api/riders/me/settlement-suggestion
→ SettlementSuggestionDTO {
     suggested_business_id,
     suggested_business_name,
     reason: NEXT_PICKUP | HIGHEST_ORIGIN_DEBT | NEAREST | ADMIN_FALLBACK,
     active_order_id?,
     distance_m?,
     amount_suggested?  // min(current_cash, tope overflow) opcional
   }
```

**Algoritmo** (ver diseño §5.2):

1. Pedidos activos del rider (`ASSIGNED`, `IN_TRAVEL`) ordenados por prioridad de ruta / `ready_at`.
2. `business_id` del primero → `NEXT_PICKUP`.
3. Si no hay activos: comercio con mayor deuda de origen no compensada para ese rider.
4. Fallback: admin business del pool.

### Integración mobile

- [x] Al abrir `ModalLiquidarEfectivo` o banner de tope: fetch suggestion.
- [x] Preseleccionar comercio sugerido; mostrar copy: **“Rendí en {nombre} — próximo retiro de tu ruta”**.
- [x] El rider **no puede elegir otro comercio** (enforcement B3); mobile muestra solo el local indicado.
- [x] Guardar `suggested_business_id` en `POST cash-settlement` (auditoría).

### Integración assign (Fig. 4)

- [x] Cuando rider supera tope y tiene pedido CASH en cola: API expone flag `settlement_required: true` en `GET /api/riders/me` o cash-balance.
- [x] Mobile: banner bloqueante antes de acciones de pedido CASH.
- [x] Planning: ya excluye por tope; documentar que tras confirmación de rendición el rider reingresa en próxima corrida.

### Tests

- [x] `SettlementSuggestionIntegrationTest.nextPickup_fromAssignedOrder`
- [x] `SettlementSuggestionIntegrationTest.fallback_whenNoActiveOrders`

---

## Fase B — Balances inter-comercio

### Modelo — snapshot en liquidación

Al `LiquidationService.close`, calcular y persistir `cash_balance_snapshot` (JSON en liquidación o tabla hija):

```json
{
  "lines": [
    {
      "business_id": 1,
      "business_name": "Café A",
      "cash_origin_total": 10000,
      "cash_destination_total": 0,
      "net_balance": -10000,
      "action": "RECEIVE_FROM_ADMIN"
    },
    {
      "business_id": 2,
      "business_name": "Bar B",
      "cash_origin_total": 2000,
      "cash_destination_total": 10000,
      "net_balance": 8000,
      "action": "PAY_TO_ADMIN"
    }
  ],
  "pool_cash_collected_total": 12000,
  "pool_cash_settled_confirmed_total": 10000,
  "reconciliation_ok": false
}
```

**Reglas de cálculo** (período `[start, end]` del pool):

| Campo | Query |
|-------|-------|
| `cash_origin_total` | Σ `CASH_COLLECTED` donde `payment.business_id = B` |
| `cash_destination_total` | Σ `CASH_SETTLED` **`CONFIRMED`** donde `payment.business_id = B` |
| `net_balance` | `destination − origin` |
| `action` | `net > 0` → `PAY_TO_ADMIN`; `net < 0` → `RECEIVE_FROM_ADMIN`; else `BALANCED` |

`reconciliation_ok`: Σ origins ≈ Σ destinations confirmados (tolerancia centavos) **dentro del pool**.

### API

| Método | Ruta | Rol |
|--------|------|-----|
| `GET` | `/api/liquidations/{id}/cash-balances` | Admin pool, comercio (solo su línea) |
| `GET` | `/api/liquidations/{id}/cash-balances/matrix` | Admin — vista completa + totales hub |

### Extender `LiquidationSummaryDTO` (opcional)

Agregar campos no breaking:

- `net_balance_by_business` solo en endpoint dedicado (preferido).
- Mantener summary agregado existente para compatibilidad.

### Tests

- [x] `LiquidationCashBalanceIntegrationTest.mixedOrigins_singleDestination`
- [x] `LiquidationCashBalanceIntegrationTest.onlyConfirmedSettlementsCount`
- [x] `LiquidationCashBalanceIntegrationTest.snapshot_immutableAfterClose`
- [x] Caso informe 6.2 numérico (A −10k, B +8k con datos seed).

### Honorarios — convivencia

- [x] `cash_compensation` del rider **sigue** basado en collected − settled **del rider** (no reemplazar).
- [x] Documentar que balance inter-comercio es **vista contable** para transferencias manuales; no modifica honorario neto automáticamente en v1.

---

## Fase C — UI liquidación clara

### Web — comercio (`PoolLiquidationsSection` o tab nueva)

**Tab “Balance de efectivo”** al seleccionar liquidación cerrada:

| Columna | Descripción |
|---------|-------------|
| Cobrado por tus pedidos | `cash_origin_total` |
| Recibido en tu local | `cash_destination_total` |
| **Balance** | `net_balance` con color verde/rojo |
| **Qué hacer** | Texto accionable según `action` |

Ejemplo copy:

- Balance **−$10.000**: “Te corresponde recibir **$10.000** del administrador del pool (efectivo cobrado en tus pedidos y rendido en otro local).”
- Balance **+$8.000**: “Debes transferir **$8.000** al administrador del pool (recibiste efectivo de pedidos de otros comercios).”

Mostrar CBU del admin (spec 017) con botón copiar.

### Web — admin

**Tab “Compensación entre comercios”**:

- Tabla completa §6.4 del diseño.
- Fila resumen admin: total a recibir, total a pagar, diferencia.
- Alerta si `reconciliation_ok = false` (efectivo en mano de riders o rendiciones pendientes).

### Mobile

- [ ] Solo lectura: rider ve historial de rendiciones confirmadas (no matriz inter-comercio en v1).

---

## Criterios de aceptación (M1–M8)

| ID | Criterio |
|----|----------|
| M1 | API sugerencia devuelve comercio del próximo pedido activo |
| M2 | Mobile preselecciona comercio sugerido con copy claro |
| M3 | Liquidación cerrada persiste snapshot de balances |
| M4 | Comercio A con cobros $10k y $0 recibidos muestra net **−$10.000** |
| M5 | Comercio B que recibió rendición ajena muestra net **positivo** |
| M6 | Rendiciones `PENDING` no entran en `cash_destination_total` |
| M7 | Admin ve matriz completa y totales hub |
| M8 | Tests integración + `npm run build` web verde |

---

## Fuera de alcance (021)

- Transferencias bancarias automáticas.
- Modo estricto: rechazar rendición en comercio no sugerido — **implementado (B3)**; override solo `ROLE_ADMIN`.
- Export CSV de matriz (caso 7.3 — spec futura).
- Auto `cash_settlement_blocked` por reject (spec futura).

---

## Verificación

```bash
cd api && mvn test -Dtest='*SettlementSuggestion*','*LiquidationCashBalance*'
cd web && npm run build
# Manual: escenario Café A + Bar B del diseño §3.4
```

---

## Commit sugerido

```text
feat(spec-021): sugerencia de rendición en ruta y saldos inter-comercio en liquidación
```

---

## Checklist post-implementación

- [ ] [`checklist.md`](./checklist.md) — filas 020 y 021
- [x] [`correcciones-informe-3er-ciclo.md`](../documentacion/correcciones-informe-3er-ciclo.md) §2.5 Fig. 4
- [x] [`pendientes-3er-ciclo.md`](../documentacion/pendientes-3er-ciclo.md) §1.3–1.5
- [ ] Casos manuales informe 5.3, 6.2 alineados
