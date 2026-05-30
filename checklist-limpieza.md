# Checklist de limpieza API Java

Reporte inicial para ordenar deuda tecnica, duplicaciones y posibles campos/tablas sin uso claro. La idea es ir tachando items a medida que se resuelven o se deciden explicitamente como "se queda".

## Prioridad alta

- [x] Centralizar validacion y lectura de comprobantes en `PaymentProofSupport`.
  - `CashCompensationService` delega en `PaymentProofSupport` (incluye `image/jpg`).
  - Archivos: `CashCompensationService.java`, `PaymentProofSupport.java`, `LiquidationService.java`.

- [x] Unificar validacion de CBU / alias de pago.
  - Helper `PayoutDetailsNormalizer` + `PayoutCbuValidator`.
  - Archivos: `BusinessService.java`, `RiderService.java`, `PayoutCbuValidator.java`.

- [x] Extraer manejo de invitaciones a pools.
  - `PoolInvitationService` + delegacion en `PoolService`, `RiderService`, `PoolAuthorization`.
  - Tests: `PoolInvitationIntegrationTest`.

- [x] Separar responsabilidades de `OrderService`.
  - Extracciones: `OrderAccessPolicy`, `OrderStatusTransitionPolicy`, `OrderGeocodingService`, `OrderAssignmentValidator`, `OrderQuerySupport`.
  - `PoolPlanningTriggerPublisher` para eventos de planning.
  - Archivo: `OrderService.java` (facade).

- [x] Separar responsabilidades de `PoolService` (parcial).
  - Hecho: `PoolGeoService`, `PoolHonorarioConfigValidator`, invitaciones via `PoolInvitationService`.
  - Pendiente opcional: `PoolMembershipService`, `PoolReadModelService` / `PoolDashboardService`.
  - Archivo: `PoolService.java`.

## Prioridad media

- [x] Extraer publicacion de eventos de planning.
  - `PoolPlanningTriggerPublisher` usado en Order, Reassign, Rider, Shift, JoinRequest, Incident, scheduler.

- [x] Mover logica de negocio fuera de `LiquidationController`.
  - `LiquidationAccessService`, `LiquidationReadModelService`, `LiquidationProofResponseHelper`.

- [x] Dividir `LiquidationService`.
  - `LiquidationQueryService`, `LiquidationClosingService`, `RiderPayoutService`, `BusinessServicePaymentService`; facade `LiquidationService`.

- [x] Dividir `CashCompensationService`.
  - `CashCompensationCycleService`, `CashCompensationTransferService`, `CashCompensationNotificationService`; facade `CashCompensationService`.

- [x] Simplificar `ShiftReservationService.availability(...)`.
  - `invitationToken` removido del service; sigue en controller + `@PreAuthorize`.

- [x] Extraer ejecucion comun de migraciones SQL.
  - `SqlMigrationExecutor` con modos de comentarios; runners delegan.
  - V011 ajustado para H2 (ALTER por columna).

- [x] Revisar duplicacion en DAOs y queries.
  - Predicados compartidos en `OrderJpaDao`, `PaymentJpaDao`, `ShiftReservationJpaDao`.

## Prioridad baja

- [x] Centralizar nombres de display para riders.
  - `DisplayNames.rider(Rider)` en mappers/services detectados.

- [x] Centralizar defaults magicos.
  - `CashDefaults` (limite cash, corte compensacion diaria, timezone).

- [x] Estandarizar `@Transactional`.
  - Spring `@Transactional` en `OrderService`, `RiderService`, `BusinessService`, `PoolAutoAssignmentService` + `readOnly` en lecturas.

- [ ] Revisar `PlanningProperties`.
  - Es una clase grande de configuracion.
  - Posible mejora: agrupar en clases/records anidados por area: batch, routing, refill, geo, providers.

- [ ] Revisar separacion de responsabilidades en emails/notificaciones.
  - `EmailService` combina cliente SMTP y templates.
  - `NotificationService` repite extraccion de tokens y armado de push messages.
  - Posible solucion: separar cliente, templates y helpers de envio por destinatario.

## Campos, tablas y configuraciones a decidir

- [ ] Decidir si `cash_compensation_transfers.admin_notes` se usa.
  - Existe en migration, model y DTO.
  - No se encontro flujo que lo escriba.
  - Opciones: agregar endpoint/flujo admin o removerlo.

- [ ] Decidir si `pools.daily_cash_compensation_enabled` sigue teniendo sentido.
  - Parece forzado a `true` en la practica.
  - `CashCompensationService` lo asegura y el patch no permite desactivarlo realmente.
  - Opciones: mantenerlo como compatibilidad/historial o remover/simplificar.

- [ ] Implementar o remover semantica de `pool_join_requests.expires_at`.
  - Se setea y se expone.
  - No se usa para filtrar ni expirar requests pendientes.
  - Riesgo: requests vencidas pueden seguir bloqueando nuevas solicitudes.

- [ ] Confirmar intencion de campos audit-only.
  - `payments.confirmed_by_business_id`
  - `cash_compensation_transfers.proof_uploaded_by_auth_user_id`
  - `cash_compensation_transfers.reviewed_by_auth_user_id`
  - `business_service_payments.proof_uploaded_by_auth_user_id`
  - `business_service_payments.reviewed_by_auth_user_id`
  - Si son auditoria futura, se quedan. Si no, simplificar.

- [ ] Confirmar uso futuro de bloqueo de join por pool.
  - `businesses.pool_join_blocked_at`
  - `businesses.pool_join_blocked_pool_id`
  - `riders.pool_join_blocked_at`
  - `riders.pool_join_blocked_pool_id`
  - Se setean, pero parecen poco usados fuera del motivo/estado.

- [ ] Revisar `PaymentType.CASH_ADJUSTMENT`.
  - No se encontro uso productivo mas alla del enum.
  - Remover si no hay feature pendiente.

- [ ] Revisar config `app.shifts.default-slot-duration-minutes`.
  - Aparece como referencia documental.
  - No se encontro uso en logica productiva.

## Sugerencia de orden de trabajo

- [x] 1. Resolver duplicaciones de bajo riesgo: proofs, CBU/alias, display names y defaults.
- [x] 2. Extraer `PoolInvitationService` y `PlanningTriggerPublisher`.
- [x] 3. Limpiar controllers moviendo filtros/proyecciones a services.
- [x] 4. Dividir `OrderService` y `PoolService` con tests alrededor de autorizacion/transiciones.
- [x] 5. Dividir `LiquidationService` y `CashCompensationService`.
- [ ] 6. Decidir campos/schema antes de borrar migraciones o columnas.
