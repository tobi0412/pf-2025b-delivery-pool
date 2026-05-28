# Spec 022 — Compensación diaria de efectivo con comprobantes

**Estado:** ✅ implementado (mayo 2026)  
**Docs:** [`antifraude-efectivo-bilateral.md`](../documentacion/antifraude-efectivo-bilateral.md) §3.3, §13 · [`021`](./021-rendicion-proximo-local-y-saldos.md) · [`017`](./017-informe-cierre-cbu-liquidacion.md)  
**REQ:** 5–6 · Casos **6.2**, **6.3** · User story §6

## Objetivo

Completar el circuito **hub (admin del pool)** que hoy solo calcula saldos inter-comercio al cerrar liquidación:

1. A una **hora configurable por el admin** (fin de día operativo), calcular balances de efectivo del período.
2. Los comercios con **saldo positivo** (`PAY_TO_ADMIN`) deben **transferir al admin** (CBU/alias ya registrados) el monto indicado y **subir comprobante**.
3. El **admin valida** esas transferencias entrantes.
4. El admin **distribuye** a comercios con **saldo negativo** (`RECEIVE_FROM_ADMIN`) y **sube comprobante** de cada pago saliente.
5. Los comercios pueden **ver el comprobante** de lo que recibieron (acuse).

Las transferencias bancarias siguen siendo **fuera del sistema** (sin pasarela). El software registra montos, estados y evidencia (comprobantes).

## Relación con spec 021

| Spec 021 (✅) | Spec 022 (este) |
|---------------|-----------------|
| Calcula `net_balance` por comercio | **Operacionaliza** el cobro/distribución vía admin |
| Snapshot al **cerrar liquidación semanal** | **Ciclo diario** de compensación (independiente o acoplado) |
| Muestra “transferir al admin” / “recibir del admin” | Flujo con **deadline**, **comprobantes** y **validación** |
| CBU admin visible | CBU admin **en pantalla de pago** con monto exacto |

**Decisión de diseño:** el ciclo diario de efectivo es un **artefacto aparte** (`CashCompensationCycle`), no reemplaza la liquidación semanal de honorarios. Puede reutilizar `CashBalanceService.compute()` sobre un período `[cycle_start, cycle_end]`.

---

## Flujo operativo (resumen)

```mermaid
sequenceDiagram
  participant S as Scheduler
  participant API as Backend
  participant Pos as Comercio saldo +
  participant Adm as Admin pool
  participant Neg as Comercio saldo -

  S->>API: Cierra ciclo del día (hora config)
  API->>API: compute balances (021)
  API->>Pos: Notificación: transferir $X al admin
  Pos->>API: POST comprobante BUSINESS_TO_ADMIN
  Adm->>API: PATCH validar / rechazar comprobante
  Adm->>API: POST comprobante ADMIN_TO_BUSINESS (cada uno)
  API->>Neg: Notificación: recibiste compensación (ver comprobante)
  Adm->>API: Cerrar ciclo cuando todo distribuido
```

---

## Configuración del pool (admin)

Nuevos campos en `Pool` (o JSON `cash_compensation_config`):

| Campo | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `daily_cash_compensation_enabled` | boolean | `false` | Activa ciclos diarios |
| `daily_cash_compensation_time` | `LocalTime` | `23:00` | Hora de corte del día operativo |
| `daily_cash_compensation_timezone` | `ZoneId` | `America/Argentina/Buenos_Aires` | Zona horaria del corte |
| `daily_compensation_grace_hours` | int | `24` | Plazo para que comercios suban comprobante antes de alerta |
| `require_all_inbound_before_payout` | boolean | `true` | Admin solo puede marcar pagos salientes tras validar entradas |

**UI:** sección en `PoolAdminWorkspace` (junto a honorarios / liquidaciones): hora, toggle activo, preview “próximo corte”.

**API:**

- `GET /api/pools/{id}/cash-compensation-config`
- `PATCH /api/pools/{id}/cash-compensation-config` — solo admin pool / `ROLE_ADMIN`

---

## Modelo de datos

### `cash_compensation_cycles`

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | PK | |
| `pool_id` | FK | |
| `period_start` | timestamp | Inicio del día operativo (corte anterior o medianoche según config) |
| `period_end` | timestamp | = instante del corte |
| `status` | enum | Ver máquina de estados abajo |
| `balance_snapshot` | JSONB | Mismo schema que `CashBalanceSnapshot` (021) |
| `created_at` | timestamp | |
| `closed_at` | timestamp | nullable |

**Estados del ciclo:**

| Estado | Significado |
|--------|-------------|
| `OPEN` | Período en curso; preview disponible |
| `AWAITING_INBOUND` | Corte hecho; esperando comprobantes de comercios con saldo + |
| `AWAITING_OUTBOUND` | Entradas validadas (o parcial); admin distribuyendo |
| `CLOSED` | Ciclo completo; acuse final |
| `CLOSED_WITH_EXCEPTIONS` | Cierre forzado con líneas pendientes (auditoría) |

### `cash_compensation_transfers`

Una fila por comercio y dirección en un ciclo.

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | PK | |
| `cycle_id` | FK | |
| `business_id` | FK | Comercio involucrado |
| `direction` | enum | `BUSINESS_TO_ADMIN` \| `ADMIN_TO_BUSINESS` |
| `amount` | decimal | Siempre positivo; monto a transferir |
| `status` | enum | `PENDING` \| `PROOF_SUBMITTED` \| `APPROVED` \| `REJECTED` \| `PAID` |
| `proof_storage_key` | varchar | Ruta en object storage |
| `proof_uploaded_at` | timestamp | |
| `proof_uploaded_by_auth_user_id` | varchar | Supabase sub |
| `reviewed_at` | timestamp | Admin valida inbound |
| `reviewed_by_auth_user_id` | varchar | |
| `rejection_reason` | text | Si `REJECTED` |
| `admin_notes` | text | Opcional en outbound |

**Reglas:**

- Línea `BUSINESS_TO_ADMIN` se crea si `net_balance > 0` (monto = `net_balance`).
- Línea `ADMIN_TO_BUSINESS` se crea si `net_balance < 0` (monto = `abs(net_balance)`).
- Comercio con `BALANCED` no genera transferencia.

### Almacenamiento de comprobantes

- **Prod (ECS):** bucket S3 privado creado por Terraform (`infra/s3.tf`). Credenciales vía IAM role del task; env `CASH_COMPENSATION_STORAGE=s3`, `CASH_COMPENSATION_S3_BUCKET`, `AWS_REGION`.
- **Dev local:** `CASH_COMPENSATION_STORAGE=local` (filesystem en temp).
- **Legacy opcional:** `storage=supabase` (`SupabaseCashCompensationProofStorage`) si se prefiere Supabase Storage.
- Key de objeto: `{pool_id}/{cycle_id}/{transfer_id}.{pdf|jpg|png}` (prefijo `cash-compensation-proofs/` en Supabase legacy).
- Tamaño máx. configurable (ej. 5 MB).
- Tipos MIME: `image/jpeg`, `image/png`, `application/pdf`.
- Descarga vía API autenticada (solo admin + comercio de la línea); no URLs públicas.

---

## Scheduler

`DailyCashCompensationScheduler` (similar a `LiquidationPeriodScheduler`):

1. Cada minuto (o cron fino), para cada pool con `daily_cash_compensation_enabled`:
2. Si `now` en timezone del pool ≥ `daily_cash_compensation_time` y **no existe ciclo** con `period_end` = hoy:
3. `period_end` = hoy a la hora configurada; `period_start` = corte anterior o inicio del día.
4. `CashBalanceService.compute(poolId, start, end, null)` → persistir snapshot.
5. Crear `CashCompensationCycle` en `AWAITING_INBOUND` + líneas de transfer.
6. Notificar comercios con `BUSINESS_TO_ADMIN` (push + email si SMTP).
7. Notificar admin: resumen del ciclo + total a recibir.

**Idempotencia:** unique `(pool_id, period_end)` evita duplicar ciclos.

---

## API HTTP

### Comercio (miembro del pool)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/pools/{poolId}/cash-compensation/current` | Ciclo abierto o último; solo líneas propias |
| `GET` | `/api/pools/{poolId}/cash-compensation/cycles/{cycleId}` | Detalle si es miembro |
| `POST` | `/api/cash-compensation/transfers/{id}/proof` | `multipart/form-data` — comercio sube comprobante inbound |
| `GET` | `/api/cash-compensation/transfers/{id}/proof` | Descarga comprobante (propia línea o admin) |

### Admin del pool

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/pools/{poolId}/cash-compensation/cycles` | Historial de ciclos |
| `GET` | `/api/pools/{poolId}/cash-compensation/cycles/{cycleId}/matrix` | Todas las líneas + estados |
| `PATCH` | `/api/cash-compensation/transfers/{id}/review` | `{ approved: boolean, reason? }` — validar inbound |
| `POST` | `/api/cash-compensation/transfers/{id}/proof` | Admin sube comprobante outbound |
| `POST` | `/api/pools/{poolId}/cash-compensation/cycles/{cycleId}/close` | Cierra ciclo (validaciones) |
| `POST` | `/api/pools/{poolId}/cash-compensation/cycles/{cycleId}/force-close` | Cierre con excepciones (admin global) |

**Autorización:** reutilizar `PoolAuthorization` — comercio solo actúa sobre sus líneas; admin pool ve matriz y valida.

**Datos de pago en UI:** reutilizar `GET /api/pools/{id}/payout-info` — admin CBU para inbound; CBU de cada comercio para outbound.

---

## UI Web

### Vista principal del comercio (`/` o banner persistente)

- Si hay ciclo `AWAITING_INBOUND` y línea propia `PENDING` / `REJECTED`:
  - Banner: “Debes transferir **$X** al administrador antes de **{fecha límite}**”.
  - CBU/alias del admin + botón copiar (spec 017).
  - Botón **Subir comprobante** → modal upload.
- Si línea `PROOF_SUBMITTED`: “Comprobante en revisión”.
- Si outbound `PAID` con comprobante: “Recibiste compensación — ver comprobante”.

### Pools → Liquidaciones (nueva subpestaña o sección)

**“Compensación diaria”** (admin):

| Columna | Contenido |
|---------|-----------|
| Comercio | nombre |
| Balance del día | origin / destination / net |
| A transferir | monto + dirección |
| Estado | badge + acciones |
| Comprobante | ver / validar / subir |

**Flujo admin:**

1. Tabla de entradas pendientes → **Aprobar** / **Rechazar** (motivo).
2. Cuando entradas críticas aprobadas → habilitar **Registrar pago a {comercio}** + upload.
3. Barra de progreso: `X/Y comprobantes validados`.
4. **Cerrar ciclo del día** cuando todas las líneas outbound tienen comprobante.

### Mobile comercio (fase opcional C)

- Solo **notificación + deep link** a web para subir comprobante (upload desde mobile fuera de alcance v1).

---

## Notificaciones

| Evento | Destinatario | Canal |
|--------|--------------|-------|
| Ciclo cerrado — debés transferir | Comercio saldo + | Push + email |
| Comprobante rechazado | Comercio | Push + email |
| Comprobante aprobado | Comercio | Push (opcional) |
| Compensación enviada (outbound proof) | Comercio saldo − | Push + email con link |
| Resumen ciclo | Admin | Email |
| Recordatorio 12 h antes del plazo | Comercio sin comprobante | Push |

Reutilizar `NotificationService` + plantillas en `EmailService`.

---

## Fases de implementación

| Fase | Contenido | Obligatoria |
|------|-----------|-------------|
| **A** | Config pool + scheduler + modelo + compute snapshot diario | Sí |
| **B** | Upload comprobante inbound + validación admin + notificaciones | Sí |
| **C** | Outbound admin + comprobante + cierre ciclo + UI matriz | Sí |
| **D** | Banner en vista principal comercio + historial ciclos | Sí |
| **E** | Recordatorios, export CSV ciclo, métricas | Opcional |

---

## Criterios de aceptación

### Fase A

- [x] Admin configura hora de corte en pool; scheduler crea ciclo idempotente.
- [x] Snapshot del día coincide con `CashBalanceService` manual para mismo período.
- [x] Test: `DailyCashCompensationSchedulerTest` — no duplica ciclo; líneas PAY/RECEIVE correctas.

### Fase B

- [x] Comercio con saldo + sube PDF/JPG; estado → `PROOF_SUBMITTED`.
- [x] Admin aprueba → `APPROVED`; rechaza → `REJECTED` + motivo + notificación.
- [x] Test: `CashCompensationIntegrationTest` (inbound upload/review).

### Fase C

- [x] Admin sube comprobante outbound; comercio destino puede descargarlo.
- [x] Cierre bloqueado si `require_all_inbound_before_payout` y hay inbound sin aprobar.
- [x] Test: `CashCompensationIntegrationTest` (outbound + auto-close).

### Fase D

- [x] Banner en `/` cuando hay transferencia pendiente del comercio logueado.
- [x] Tab admin “Compensación diaria” con matriz y acciones.
- [x] E2E Playwright: mock ciclo → matriz admin (`e2e/cash-compensation-daily.spec.ts`).

---

## Fuera de alcance (v1)

- Integración bancaria / conciliación automática con extracto.
- OCR del comprobante.
- Split parcial (“transferí solo una parte”).
- Pasarela de pagos.
- Reemplazar liquidación semanal de honorarios (siguen siendo procesos separados).
- Upload de comprobante desde app mobile nativa.

---

## Riesgos y decisiones abiertas

| Tema | Opciones | Recomendación |
|------|----------|---------------|
| Período del ciclo | Medianoche–corte vs corte–corte | **Corte–corte** (24 h operativos alineados al local) |
| Ciclo con `reconciliation_ok = false` | Bloquear cierre / permitir con alerta | **Permitir cierre con alerta** + flag en ciclo |
| Comercio no sube comprobante | Escalar a admin / bloqueo operativo | **Alerta + lista morosos**; bloqueo operativo en fase futura |
| Admin sin CBU cargado | | **No iniciar ciclo**; notificar admin a completar payout-details |

---

## Verificación (cuando se implemente)

```bash
cd api && mvn test -Dtest='*CashCompensation*'
cd web && npm run build && npx playwright test e2e/cash-compensation-daily.spec.ts
```

---

## Commits sugeridos

```
feat(spec-022): config y scheduler ciclo compensación diaria
feat(spec-022): comprobantes inbound y validación admin
feat(spec-022): outbound admin, cierre ciclo y UI matriz
feat(spec-022): banner comercio en vista principal
docs: spec 022 compensación diaria con comprobantes
```

---

*Spec planificada — mayo 2026. Depende de specs 017 (CBU) y 021 (balances).*
