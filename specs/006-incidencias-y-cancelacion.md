# Spec 006 — Incidencias y cancelación sin penalización

**Estado:** implementado (flujos delivery por tipo/fase)  
**Docs:** [`excepciones-pedido.md`](../documentacion/excepciones-pedido.md)

## Objetivo

El rider reporta **incidencia** con outcome según código y fase (antes/después del retiro): devolución al comercio, ventana de corrección, remediación, reassign o cancelación inmediata — **sin** penalización automática salvo resolución admin.

## Entregables

### Backend

- [x] `OrderIncident` + enum `IncidentCode`.
- [x] `POST /api/orders/{id}/incidents` con `IncidentResolutionPolicy`.
- [x] Estados: `RETURNING`, `AWAITING_ADDRESS_FIX`, `AWAITING_MERCHANT_REMEDIATION`.
- [x] `POST /api/orders/{id}/confirm-return` (comercio/admin).
- [x] `POST /api/orders/{id}/confirm-remediation` (ORDER_DAMAGED en pickup).
- [x] `PATCH /api/orders/{id}/destination` (WRONG_ADDRESS).
- [x] `POST /api/orders/{id}/mark-at-merchant` (rider, informativo).
- [x] `POST /api/pools/{poolId}/incidents/{id}/resolve` (penalización opcional).
- [x] Scheduler de timeouts (5 min dirección, 10 min remediación).
- [x] Email + push en eventos clave.

### Mobile

- [x] Copy dinámico por código/fase; filtro de códigos permitidos.
- [x] Timer 3 min para `CLIENT_ABSENT` en destino.
- [x] Panel devolución pendiente + `mark-at-merchant`.

### Web

- [x] Banner/countdown AWAITING_* y RETURNING en operaciones.
- [x] Confirmar recepción / remediación / corregir dirección.
- [x] Admin: listado incidencias con outcome.

## Criterios de aceptación

1. `CLIENT_ABSENT` en `IN_TRAVEL` → `RETURNING`, rider asignado, comercio confirma → `CANCELLED`.
2. `WRONG_ADDRESS` → `AWAITING_ADDRESS_FIX`; corrección a tiempo restaura `ASSIGNED`/`IN_TRAVEL`.
3. `MERCHANT_CLOSED` solo pre-retiro → `CANCELLED` inmediato.
4. `RIDER_EMERGENCY` pre-retiro → `READY`; post-retiro → `RETURNING` + `confirm-return` default `REQUEUE_PRIORITY`.
5. Tests `*Incident*` en verde.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Incident*'
cd web && npm test -- --runInBand
cd mobile && npm test -- --runInBand
```
