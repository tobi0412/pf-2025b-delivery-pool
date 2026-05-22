# Checklist de specs — DeliveryPool

Estado del código frente a cada spec en [`specs/`](./). Actualizado **mayo 2026**.

**Leyenda:** ✅ implementado (criterios de aceptación cubiertos) · 🟡 parcial · ❌ no implementado

| # | Spec | Estado | Tests / verificación |
|---|------|--------|----------------------|
| 001 | [pool-operativa-asignacion-automatica](./001-pool-operativa-asignacion-automatica.md) | ✅ | `PoolAutoAssignmentIntegrationTest` |
| 002 | [turnos-slots-catalogo](./002-turnos-slots-catalogo.md) | ✅ | `PoolShiftSlotIntegrationTest` |
| 003 | [turnos-reservas-y-join-rider](./003-turnos-reservas-y-join-rider.md) | ✅ | `ShiftBookingIntegrationTest`, `RiderJoinPoolIntegrationTest` |
| 004 | [turnos-checkin-y-filtro-planning](./004-turnos-checkin-y-filtro-planning.md) | ✅ | `ShiftCheckInPlanningIntegrationTest` |
| 005 | [geocoding-al-crear-pedido](./005-geocoding-al-crear-pedido.md) | ✅ | `OrderGeocodeIntegrationTest` |
| 006 | [incidencias-y-cancelacion](./006-incidencias-y-cancelacion.md) | ✅ | `OrderIncidentIntegrationTest` |
| 007 | [reassign-pedidos-abandonados](./007-reassign-pedidos-abandonados.md) | ✅ | `OrderReassignIntegrationTest` |
| 008 | [pool-config-honorarios](./008-pool-config-honorarios.md) | ✅ | `PoolHonorarioConfigIntegrationTest` |
| 009 | [honorario-calculo-y-preview](./009-honorario-calculo-y-preview.md) | ✅ | `HonorarioServiceIntegrationTest` |
| 010 | [liquidacion-cierre-y-costos-comercio](./010-liquidacion-cierre-y-costos-comercio.md) | ✅ | `HonorarioServiceIntegrationTest` (close idempotente) |
| 011 | [web-liquidacion-y-costos](./011-web-liquidacion-y-costos.md) | ✅ | `npm run build` en `web/` |
| 012 | [penalizaciones-y-ajustes-honorario](./012-penalizaciones-y-ajustes-honorario.md) | ✅ | `HonorarioAdjustmentIntegrationTest` |
| 013 | [planning-fin-de-turno-y-ready-window](./013-planning-fin-de-turno-y-ready-window.md) | ✅ | `RefillGateEvaluatorTest` |
| 014 | [terminos-join-y-cumplimiento](./014-terminos-join-y-cumplimiento.md) | ✅ | `RiderComplianceIntegrationTest` |
| 015 | [realtime-mobile-supabase](./015-realtime-mobile-supabase.md) | ✅ | Supabase realtime; STOMP eliminado de mobile |
| 016 | [notificaciones-push-y-email](./016-notificaciones-push-y-email.md) | ✅ | `NotificationServiceTest` |
| 017 | [informe-cierre-cbu-liquidacion](./017-informe-cierre-cbu-liquidacion.md) | ✅ | `PaymentServiceIntegrationTest`, `PayoutDetailsIntegrationTest`, `LiquidationSchedulerIntegrationTest`, `HonorarioInformeBoundaryIntegrationTest`, … |
| 018 | [shift-reservations-vs-history](./018-shift-reservations-vs-history.md) | ✅ | Migración reservas + eventos (ver spec) |
| 019 | [mobile-offline-sync](./019-mobile-offline-sync.md) | ✅ | `npm test` en `mobile/` (Jest offline), manual M1–M7 |
| 020 | [antifraude-rendicion-bilateral](./020-antifraude-rendicion-bilateral.md) | ✅ | `CashSettlementBilateralIntegrationTest` |
| 021 ✅ | [rendicion-proximo-local-y-saldos](./021-rendicion-proximo-local-y-saldos.md) | ✅ | `SettlementSuggestionIntegrationTest`, `LiquidationCashBalanceIntegrationTest` |
| 022 ✅ | [compensacion-diaria-comprobantes](./022-compensacion-diaria-comprobantes.md) | ✅ | `CashCompensationIntegrationTest`, `DailyCashCompensationSchedulerTest` |
| 023 ✅ | [rendicion-gracia-en-proximo-local](./023-rendicion-gracia-en-proximo-local.md) | ✅ | `SettlementGraceIntegrationTest`, `SettlementGraceDisabledIntegrationTest`, `PlanningPairEligibilityCheckerTest` |
| 024 | [discovery-y-solicitud-join-pool](./024-discovery-y-solicitud-join-pool.md) | ✅ | Discovery lista + solicitud + aprobación admin |

**Progreso:** 24 completos · 0 parciales · 0 propuestas

Alcance vs PDF del informe: [`documentacion/informe-alcance.md`](../documentacion/informe-alcance.md).

Verificación global:

```bash
cd api && mvn test
cd web && npm run build
cd mobile && npx tsc --noEmit  # requiere node_modules con @expo/vector-icons
```

---

*Actualizado tras spec 022 (compensación diaria con comprobantes).*
