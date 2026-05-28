# Spec 005 — Geocoding al crear pedido

**Estado:** pendiente  
**Docs:** [`geocoding.md`](../documentacion/geocoding.md)

## Objetivo

Si hay **dirección de destino** y faltan coordenadas, el backend geocodifica y **persiste** antes de considerar el pedido elegible para planning.

## Prerrequisitos

- `GeoapifyGeocodeService` existente.
- Spec 004 recomendado (assign depende de geo).

## Entregables

### Backend

- [ ] En `OrderService.createOrder`: si `destinationAddress` presente y lat/lng null → `geocodeFirstLatLon` → persistir en `Order`.
- [ ] Si geocode falla: crear pedido `PENDING` con flag `geocode_failed=true` (columna o notes) → **excluido** de `findPendingByPoolId` hasta reintento.
- [ ] `POST /api/orders/{id}/retry-geocode` (comercio/admin) — reintento manual.
- [ ] Mantener `PlanningCoordinatesHydrationService` como respaldo.
- [ ] Validar geocerca pool tras geocode (misma regla que assign).

### Web

- [ ] Al crear pedido: si geocode async, mostrar “ubicación pendiente” hasta coords.

## Criterios de aceptación

1. Pedido con dirección válida BA → coords guardadas → entra en auto-assign.
2. Dirección inválida → pedido creado pero no asignado hasta retry.
3. Tests unitarios con `GeoapifyGeocodeService` mockeado.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Order*','*Geocode*'
```

## Fuera de alcance

- Geocode de negocio al alta (ya parcial en `PoolService`).

## Commit sugerido

```text
feat(spec-005): geocode y persistir coords al crear pedido
```
