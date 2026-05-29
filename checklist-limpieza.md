# Checklist de limpieza API Java

Reporte inicial para ordenar deuda tecnica, duplicaciones y posibles campos/tablas sin uso claro. La idea es ir tachando items a medida que se resuelven o se deciden explicitamente como "se queda".

## Prioridad alta

- [ ] Centralizar validacion y lectura de comprobantes en `PaymentProofSupport`.
  - `CashCompensationService` tiene `readFile` / `validateMime` propios.
  - `PaymentProofSupport` ya resuelve lectura, validacion MIME, normalizacion de content type y response type.
  - Hay inconsistencia: `PaymentProofSupport` acepta `image/jpg`, `CashCompensationService` no.
  - Archivos: `CashCompensationService.java`, `PaymentProofSupport.java`, `LiquidationService.java`.

- [ ] Unificar validacion de CBU / alias de pago.
  - `BusinessService` y `RiderService` tienen logica casi identica para exigir CBU y aplicar `PayoutDetailsPatchDTO`.
  - Ya existe `PayoutCbuValidator`.
  - Posible solucion: extender `PayoutCbuValidator` o crear un helper `PayoutDetailsNormalizer`.
  - Archivos: `BusinessService.java`, `RiderService.java`, `PayoutCbuValidator.java`.

- [ ] Extraer manejo de invitaciones a pools.
  - Validaciones de token, tipo, expiracion y consumo aparecen en `PoolService`, `RiderService` y `PoolAuthorization`.
  - Posible solucion: `PoolInvitationService` con metodos tipo `loadValidInvitation(...)`, `preview(...)`, `consume(...)` y helpers de autorizacion.
  - Archivos: `PoolService.java`, `RiderService.java`, `PoolAuthorization.java`.

- [ ] Separar responsabilidades de `OrderService`.
  - Actualmente mezcla queries, autorizacion, geocoding, retry de geocoding, transiciones de estado, asignacion, radio operativo y eventos de planning.
  - Posibles extracciones:
    - `OrderAccessPolicy`
    - `OrderLifecycleService` / `OrderStatusTransitionPolicy`
    - `OrderGeocodingService`
    - `OrderAssignmentValidator`
    - `PlanningTriggerPublisher`
  - Revisar duplicaciones entre `getOrders` / `getOrdersPage`, `markReady` / `promoteToReady` / `setStatus(READY)`.
  - Archivo: `OrderService.java`.

- [ ] Separar responsabilidades de `PoolService`.
  - Actualmente mezcla geografia/geofence/geocoding, creacion/edicion, configuracion de honorarios, invitaciones, membresias, bloqueo y armado de DTOs.
  - Posibles extracciones:
    - `PoolGeoService`
    - `PoolMembershipService`
    - `PoolConfigService`
    - `PoolInvitationService`
    - `PoolReadModelService` / `PoolDashboardService`
  - Revisar duplicacion de validacion de hourly rate / cost share entre update y patch.
  - Archivo: `PoolService.java`.

## Prioridad media

- [ ] Extraer publicacion de eventos de planning.
  - Hoy varios services publican manualmente `PoolPlanningTriggerEvent`.
  - Posible solucion: helper `PoolPlanningTriggerPublisher` con `triggerForPool(...)`, `triggerForPools(...)`, `triggerForOrder(...)`.
  - Archivos: `OrderService.java`, `OrderReassignService.java`, `RiderService.java`, `ShiftReservationService.java`, `PoolJoinRequestService.java`.

- [ ] Mover logica de negocio fuera de `LiquidationController`.
  - El controller filtra resultados segun rider/business, resuelve identidad, valida acceso y arma responses de comprobantes.
  - Posible solucion: services/read-models que reciban contexto de viewer, mas un helper para respuestas de comprobantes.
  - Archivo: `LiquidationController.java`.

- [ ] Dividir `LiquidationService`.
  - Mezcla liquidaciones, honorarios, cash balances, rider payouts, business service payments, proofs, reviews y notificaciones.
  - Posibles extracciones:
    - `LiquidationQueryService`
    - `LiquidationClosingService`
    - `RiderPayoutService`
    - `BusinessServicePaymentService`
    - `ProofService`
  - Archivo: `LiquidationService.java`.

- [ ] Dividir `CashCompensationService`.
  - Mezcla configuracion, scheduler, ciclos, transfers, maquina de estados, proofs, notificaciones y autorizacion.
  - Posibles extracciones:
    - `CashCompensationCycleService`
    - `CashCompensationTransferService`
    - `CashCompensationNotificationService`
    - `ProofService`
  - Archivo: `CashCompensationService.java`.

- [ ] Simplificar `ShiftReservationService.availability(...)`.
  - Recibe `invitationToken`, pero el service no lo usa.
  - El token se usa en `@PreAuthorize` via `PoolAuthorization`.
  - Decidir: remover parametro del service o mover la autorizacion al service.
  - Archivo: `ShiftReservationService.java`.

- [ ] Extraer ejecucion comun de migraciones SQL.
  - `SchemaMigrationRunner` y `ShiftReservationMigrationRunner` duplican carga, split y ejecucion de SQL.
  - Posible solucion corta: `SqlMigrationExecutor`.
  - Posible solucion larga: Flyway o Liquibase.
  - Archivos: `SchemaMigrationRunner.java`, `ShiftReservationMigrationRunner.java`.

- [ ] Revisar duplicacion en DAOs y queries.
  - `OrderJpaDao` repite filtros de READY/geocode/coords entre query y count.
  - `PaymentJpaDao` repite predicados de sumas y cash settlements.
  - `ShiftReservationJpaDao` repite predicados de checked-in active slot.
  - Archivos: `OrderJpaDao.java`, `PaymentJpaDao.java`, `ShiftReservationJpaDao.java`.

## Prioridad baja

- [ ] Centralizar nombres de display para riders.
  - Se repite armado de nombre/apellido en mappers, services y email.
  - Posible solucion: helper `DisplayNames.rider(Rider)`.
  - Archivos detectados: `OrderDTOMapper.java`, `RiderComplianceEventDTO.java`, `EmailService.java`, `PoolService.java`, `PoolJoinRequestService.java`, `PaymentService.java`, `ShiftReservationService.java`.

- [ ] Centralizar defaults magicos.
  - Limite cash default `500000` aparece en varios lugares.
  - Defaults de compensacion diaria aparecen en `Pool` y `CashCompensationService`.
  - Posible solucion: `CashDefaults` / `CashCompensationDefaults`.

- [ ] Estandarizar `@Transactional`.
  - Algunos services usan `jakarta.transaction.Transactional`, otros `org.springframework.transaction.annotation.Transactional`.
  - Spring `@Transactional` permite `readOnly` y mantiene consistencia.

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

- [ ] 1. Resolver duplicaciones de bajo riesgo: proofs, CBU/alias, display names y defaults.
- [ ] 2. Extraer `PoolInvitationService` y `PlanningTriggerPublisher`.
- [ ] 3. Limpiar controllers moviendo filtros/proyecciones a services.
- [ ] 4. Dividir `OrderService` y `PoolService` con tests alrededor de autorizacion/transiciones.
- [ ] 5. Dividir `LiquidationService` y `CashCompensationService`.
- [ ] 6. Decidir campos/schema antes de borrar migraciones o columnas.

