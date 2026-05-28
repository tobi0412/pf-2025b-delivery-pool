# Spec 006 — Incidencias y cancelación sin penalización

**Estado:** pendiente  
**Docs:** [`excepciones-pedido.md`](../documentacion/excepciones-pedido.md)

## Objetivo

El rider reporta **incidencia** → pedido `CANCELLED` (o reencolado admin) → rider **sin** penalización automática de honorario.

## Prerrequisitos

- Spec 001, 004.

## Entregables

### Backend

- [ ] Entidad `OrderIncident`: `order_id`, `rider_id`, `code`, `notes`, `created_at`, `resolved_by` opcional.
- [ ] Catálogo enum: `CLIENT_ABSENT`, `WRONG_ADDRESS`, `MERCHANT_CLOSED`, `ORDER_DAMAGED`, `RIDER_EMERGENCY`, etc.
- [ ] `POST /api/orders/{id}/incidents` — rider asignado o admin; body `code`, `notes`.
- [ ] Efecto default: `order.status = CANCELLED`, `cancelled_date`, liberar rider.
- [ ] No crear `RiderHonorarioAdjustment` por incidencia válida.
- [ ] Publicar evento para reassign opcional (spec 007).

### Mobile

- [ ] En detalle de pedido activo: “Reportar incidencia” → formulario código + notas.

### Web

- [ ] Admin pool: listar incidencias del período.

## Criterios de aceptación

1. Rider en `IN_TRAVEL` reporta `CLIENT_ABSENT` → pedido `CANCELLED`, sin error 500.
2. Rider no puede cancelar sin incidencia (regla existente se mantiene).
3. Tests: incidencia + estado final.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Incident*'
```

## Fuera de alcance

- Reassign automático (007).
- Penalización `ORDER_ABANDONED` (012).

## Commit sugerido

```text
feat(spec-006): API de incidencias y cancelación operativa
```
