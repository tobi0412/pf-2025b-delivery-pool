# Spec 001 — Pool operativa: solo asignación automática

**Estado:** implementado  
**Docs:** [`pool-operativa.md`](../documentacion/pool-operativa.md)

## Objetivo

Alinear el producto con “la gracia es el auto-assign”: el comercio del pool **no** asigna manual; el rider en pool **no** toma `PENDING` desde la app. El sistema sigue funcionando con el planning ya existente.

## Prerrequisitos

- Repo actual con `PoolAutoAssignmentService` operativo.
- Tests de integración de auto-assign pasando.

## Entregables

### Backend

- [x] Si el pedido pertenece a un negocio con `pool` y `app.planning.auto-assign-enabled=true`, rechazar `POST /api/orders/{id}/assign/{riderId}` para `ROLE_BUSINESS` con `409` (`ConflictException`).
- [x] Mantener assign para `ROLE_ADMIN` (soporte) opcional vía flag `POOL_ALLOW_ADMIN_MANUAL_ASSIGN=true` (default true en dev).
- [x] Documentar en comentario del controller.

### Mobile

- [x] Si `rider.pool_id != null`, ocultar botón “Aceptar pedido” en `PENDING` (banner informativo).
- [x] Quitar botones Aceptar/Rechazar en flujo pool (`HomeScreen`).
- [x] Pantalla principal: pedidos `ASSIGNED` / `IN_TRAVEL` del rider logueado (`PedidosScreen`).

### Web

- [x] Confirmar que no hay flujo de assign manual en dashboard pool (ya OK).
- [x] API devuelve 409 si comercio intenta assign (sin UI legacy de assign).

## Criterios de aceptación

1. Comercio en pool con auto-assign: `POST assign` → error controlado.
2. Rider pool: no puede auto-asignarse vía API con JWT de rider.
3. Crear pedido → sigue disparando auto-assign → pedido pasa a `ASSIGNED` si hay rider `available`.
4. `mvn test` en `api/` verde.

## Verificación

```bash
cd api && mvn -q test
# Manual: crear pedido en pool demo, verificar assign automático sin botón aceptar en mobile
```

## Fuera de alcance

- Turnos / bookings (spec 004).
- Reassign (spec 007).
- Incidencias (spec 006).

## Commit sugerido

```text
feat(spec-001): bloquear assign manual en pools con auto-assign
```
