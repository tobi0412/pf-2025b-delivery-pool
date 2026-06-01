# Funcionalidades mobile pendientes

> **Estado:** implementado (mayo 2026) — ver diseño y plan:
> - [`docs/superpowers/specs/2026-05-20-mobile-pendientes-y-mi-pool-design.md`](../docs/superpowers/specs/2026-05-20-mobile-pendientes-y-mi-pool-design.md)
> - [`docs/superpowers/plans/2026-05-20-mobile-pendientes-y-mi-pool.md`](../docs/superpowers/plans/2026-05-20-mobile-pendientes-y-mi-pool.md)

Contraste entre lo que piden `documentacion/`, `specs/` y el código en `mobile/` (mayo 2026).

---

## Críticas para operar

1. **Elegibilidad por turno** — resuelta con suscripción vigente + check-in activo.
2. **Disponibilidad manual** — descartada para planning; check-out termina la elegibilidad.

## Parcialmente implementadas

3. **Cola PENDING** read-only  
4. **Incidencias con notas**  
5. **Banner `cash_settlement_blocked`** en Pedidos  
6. **Geocerca en check-in**

## Realtime y notificaciones

7. Realtime `shift_reservations`
8. Push al restaurar sesión  
9. Avisos compliance in-app (+ API rider)

## Offline (spec 019 — implementado)

13. **Cola offline** — `mobile/src/offline/`: mutaciones `ORDER_STATUS` / `ORDER_INCIDENT` en AsyncStorage, flush vía `OfflineSyncEngine`, banner y modal de conflicto en `PedidosScreen`. Ver [`mobile-offline-sync.md`](mobile-offline-sync.md).

## Onboarding

10. Sin `DEFAULT_POOL_ID` en registro  
11. Estados `NO_SHOW` / `late_cancel` en Mis turnos

## Añadido en diseño (2026-05-20)

12. **Pantalla Mi pool** — hub desde Pedidos; CBU solo adentro; disponibilidad híbrida (check-in + switch).

## Opcionales (fase E)

Historial entregados, editar perfil, ETA slot, deep link push mejorado.

---

## Prioridad de implementación

A → B → C → D → E (alcance **D** aprobado).

## Referencias

| Área | Ubicación |
|------|-----------|
| Código mobile | `mobile/src/screens/*`, `mobile/app/*` |
| API rider | `RiderController`, `ShiftReservationController`, `OrderController` |
| Specs | `specs/checklist.md` |
