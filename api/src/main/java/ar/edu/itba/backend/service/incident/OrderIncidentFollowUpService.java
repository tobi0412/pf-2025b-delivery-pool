package ar.edu.itba.backend.service.incident;

import ar.edu.itba.backend.config.IncidentProperties;
import ar.edu.itba.backend.dto.ConfirmReturnDTO;
import ar.edu.itba.backend.dto.UpdateOrderDestinationDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderIncident;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.OrderIncidentJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.EmailService;
import ar.edu.itba.backend.service.GeoapifyGeocodeService;
import ar.edu.itba.backend.service.NotificationService;
import ar.edu.itba.backend.service.OrderAccessPolicy;
import ar.edu.itba.backend.service.PoolGeoService;
import ar.edu.itba.backend.service.PoolPlanningTriggerPublisher;
import ar.edu.itba.backend.service.RiderPayAdjustmentService;
import ar.edu.itba.backend.util.DisplayNames;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

@Service
@Transactional
public class OrderIncidentFollowUpService {

    private final OrderJpaDao orderDao;
    private final OrderIncidentJpaDao incidentDao;
    private final RiderJpaDao riderDao;
    private final AdminProfileJpaDao adminProfileJpaDao;
    private final IncidentProperties incidentProperties;
    private final IncidentResolutionPolicy resolutionPolicy;
    private final PoolAuthorization poolAuthorization;
    private final OrderAccessPolicy accessPolicy;
    private final GeoapifyGeocodeService geoapifyGeocodeService;
    private final PoolGeoService poolGeoService;
    private final PoolPlanningTriggerPublisher planningTriggerPublisher;
    private final EmailService emailService;
    private final NotificationService notificationService;
    private final RiderPayAdjustmentService riderPayAdjustmentService;

    public OrderIncidentFollowUpService(
        OrderJpaDao orderDao,
        OrderIncidentJpaDao incidentDao,
        RiderJpaDao riderDao,
        AdminProfileJpaDao adminProfileJpaDao,
        IncidentProperties incidentProperties,
        IncidentResolutionPolicy resolutionPolicy,
        PoolAuthorization poolAuthorization,
        OrderAccessPolicy accessPolicy,
        GeoapifyGeocodeService geoapifyGeocodeService,
        PoolGeoService poolGeoService,
        PoolPlanningTriggerPublisher planningTriggerPublisher,
        EmailService emailService,
        NotificationService notificationService,
        RiderPayAdjustmentService riderPayAdjustmentService
    ) {
        this.orderDao = orderDao;
        this.incidentDao = incidentDao;
        this.riderDao = riderDao;
        this.adminProfileJpaDao = adminProfileJpaDao;
        this.incidentProperties = incidentProperties;
        this.resolutionPolicy = resolutionPolicy;
        this.poolAuthorization = poolAuthorization;
        this.accessPolicy = accessPolicy;
        this.geoapifyGeocodeService = geoapifyGeocodeService;
        this.poolGeoService = poolGeoService;
        this.planningTriggerPublisher = planningTriggerPublisher;
        this.emailService = emailService;
        this.notificationService = notificationService;
        this.riderPayAdjustmentService = riderPayAdjustmentService;
    }

    public void applyOutcome(Order order, OrderIncident incident, IncidentOutcome outcome) {
        order.setActiveIncidentId(incident.getId());
        order.setPreIncidentStatus(order.getStatus());
        LocalDateTime now = LocalDateTime.now();

        switch (outcome.type()) {
            case CANCEL_IMMEDIATE -> applyCancelImmediate(order, now);
            case RETURN_TO_MERCHANT -> applyReturnToMerchant(order);
            case REASSIGN_READY -> applyReassignReady(order);
            case AWAIT_ADDRESS_FIX -> applyAwaitAddressFix(order, now);
            case AWAIT_MERCHANT_REMEDIATION -> applyAwaitMerchantRemediation(order, now);
            case AWAIT_MERCHANT_CLOSED_CONFIRM -> applyAwaitMerchantClosedConfirm(order, now);
            default -> throw new IllegalStateException("Outcome no soportado: " + outcome.type());
        }
    }

    public void notifyAfterIncidentReported(Order order, OrderIncident incident) {
        Business business = order.getBusiness();
        if (business == null) {
            return;
        }
        Pool pool = business.getPool();
        String businessEmail = business.getEmail();
        String poolName = pool != null ? pool.getName() : "pool";
        String riderLabel = incident.getRider() != null ? DisplayNames.rider(incident.getRider()) : "repartidor";
        String codeLabel = incident.getCode() != null ? incident.getCode().displayName() : "incidencia";

        switch (order.getStatus()) {
            case AWAITING_ADDRESS_FIX -> emailService.sendAddressCorrectionNeeded(
                businessEmail,
                poolName,
                order.getId(),
                incidentProperties.getAddressCorrectionWindowMinutes()
            );
            case AWAITING_MERCHANT_REMEDIATION -> emailService.sendMerchantRemediationNeeded(
                businessEmail,
                poolName,
                order.getId(),
                incidentProperties.getMerchantRemediationWindowMinutes()
            );
            case AWAITING_MERCHANT_CLOSED_CONFIRM -> emailService.sendMerchantClosedConfirmationNeeded(
                businessEmail,
                poolName,
                order.getId(),
                incidentProperties.getMerchantClosedConfirmWindowMinutes(),
                riderLabel
            );
            case RETURNING -> emailService.sendOrderReturningPending(
                businessEmail,
                poolName,
                order.getId()
            );
            default -> emailService.sendIncidentReported(
                businessEmail,
                poolName,
                order.getId(),
                codeLabel,
                riderLabel,
                incident.getNotes()
            );
        }

        if (pool != null && pool.getAdminAuthUserId() != null) {
            adminProfileJpaDao.findByAuthUserId(pool.getAdminAuthUserId())
                .ifPresent(admin -> emailService.sendIncidentReportedAdmin(
                    admin.getEmail(),
                    poolName,
                    order.getId(),
                    codeLabel,
                    riderLabel,
                    incident.getNotes()
                ));
        }
    }

    public Order confirmReturn(long orderId, ConfirmReturnDTO body, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertMerchantOrAdminCanAct(order, authentication);
        if (order.getStatus() != OrderStatus.RETURNING) {
            throw new IllegalArgumentException("Solo se puede confirmar devolución en pedidos RETURNING");
        }

        OrderIncident incident = loadActiveIncident(order);
        ConfirmReturnAction action = body.action() != null
            ? body.action()
            : resolutionPolicy.defaultConfirmReturnAction(incident.getCode());

        LocalDateTime now = LocalDateTime.now();
        order.setReturnConfirmedAt(now);
        order.setReturnRequired(false);

        Rider rider = order.getRider();
        switch (action) {
            case CANCEL -> {
                order.setStatus(OrderStatus.CANCELLED);
                order.setCancelledDate(now);
                order.setRider(null);
                clearIncidentFlowFields(order);
            }
            case REQUEUE, REQUEUE_PRIORITY -> {
                order.setStatus(OrderStatus.READY);
                order.setRider(null);
                order.setAssignedDate(null);
                order.setPickedUpDate(null);
                clearIncidentFlowFields(order);
            }
            default -> throw new IllegalStateException("Acción no soportada: " + action);
        }

        emailService.sendReturnConfirmed(
            order.getBusiness() != null ? order.getBusiness().getEmail() : null,
            order.getBusiness() != null && order.getBusiness().getPool() != null
                ? order.getBusiness().getPool().getName()
                : null,
            order.getId(),
            action.name()
        );
        if (rider != null) {
            notificationService.notifyReturnConfirmed(rider, order, action);
        }

        if (action == ConfirmReturnAction.REQUEUE_PRIORITY) {
            planningTriggerPublisher.triggerForOrder(order);
        } else if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
            planningTriggerPublisher.triggerForPool(order.getBusiness().getPool().getId());
        }
        return order;
    }

    public Order markAtMerchant(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertAssignedRider(order, authentication);
        if (order.getStatus() != OrderStatus.RETURNING) {
            throw new IllegalArgumentException("Solo se puede marcar llegada al comercio en pedidos RETURNING");
        }
        order.setReturnMarkedAtMerchantAt(LocalDateTime.now());
        return order;
    }

    public Order updateDestination(long orderId, UpdateOrderDestinationDTO body, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertMerchantOrAdminCanAct(order, authentication);
        if (order.getStatus() != OrderStatus.AWAITING_ADDRESS_FIX) {
            throw new IllegalArgumentException("Solo se puede corregir destino en AWAITING_ADDRESS_FIX");
        }
        LocalDateTime deadline = order.getAddressCorrectionDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isBefore(deadline)) {
            throw new IllegalArgumentException("La ventana de corrección de dirección venció");
        }

        order.setDestinationAddress(body.destinationAddress().trim());
        if (body.destinationLatitude() != null && body.destinationLongitude() != null) {
            Business business = order.getBusiness();
            if (business != null && business.getPool() != null) {
                poolGeoService.assertCoordinatesInsidePoolGeofence(
                    business.getPool(),
                    body.destinationLatitude(),
                    body.destinationLongitude()
                );
            }
            order.setDestinationLatitude(body.destinationLatitude());
            order.setDestinationLongitude(body.destinationLongitude());
            order.setGeocodeFailed(false);
        } else {
            order.setDestinationLatitude(null);
            order.setDestinationLongitude(null);
            order.setGeocodeFailed(false);
            geocodeDestination(order);
        }

        if (order.getDestinationLatitude() == null || order.getDestinationLongitude() == null) {
            throw new IllegalArgumentException("No se pudo geocodificar la nueva dirección");
        }

        OrderStatus restore = order.getPreIncidentStatus() != null
            ? order.getPreIncidentStatus()
            : OrderStatus.ASSIGNED;
        order.setStatus(restore);
        order.setAddressCorrectionDeadlineAt(null);
        order.setActiveIncidentId(null);
        order.setPreIncidentStatus(null);

        Rider rider = order.getRider();
        if (rider != null) {
            notificationService.notifyDestinationUpdated(rider, order);
        }
        return order;
    }

    public Order confirmRemediation(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertMerchantOrAdminCanAct(order, authentication);
        if (order.getStatus() != OrderStatus.AWAITING_MERCHANT_REMEDIATION) {
            throw new IllegalArgumentException("Solo se puede confirmar remediación en AWAITING_MERCHANT_REMEDIATION");
        }
        LocalDateTime deadline = order.getMerchantRemediationDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isBefore(deadline)) {
            throw new IllegalArgumentException("La ventana de remediación venció");
        }

        order.setStatus(OrderStatus.ASSIGNED);
        order.setMerchantRemediationDeadlineAt(null);
        order.setActiveIncidentId(null);
        order.setPreIncidentStatus(null);
        return order;
    }

    public Order confirmMerchantOpen(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertMerchantOrAdminCanAct(order, authentication);
        if (order.getStatus() != OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM) {
            throw new IllegalArgumentException("Solo se puede confirmar apertura en AWAITING_MERCHANT_CLOSED_CONFIRM");
        }
        LocalDateTime deadline = order.getMerchantClosedConfirmDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isBefore(deadline)) {
            throw new IllegalArgumentException("La ventana de confirmación venció");
        }

        OrderIncident incident = loadActiveIncident(order);
        Rider rider = incident.getRider();
        riderPayAdjustmentService.recordFalseIncidentReportPenalty(
            rider,
            order,
            incidentProperties.getFalseMerchantClosedPenaltyAmount(),
            "Reporte falso de comercio cerrado en pedido #" + order.getId()
        );

        OrderStatus restore = order.getPreIncidentStatus() != null
            ? order.getPreIncidentStatus()
            : OrderStatus.ASSIGNED;
        order.setStatus(restore);
        order.setMerchantClosedConfirmDeadlineAt(null);
        order.setActiveIncidentId(null);
        order.setPreIncidentStatus(null);
        return order;
    }

    public Order confirmMerchantClosed(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertMerchantOrAdminCanAct(order, authentication);
        if (order.getStatus() != OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM) {
            throw new IllegalArgumentException("Solo se puede confirmar cierre en AWAITING_MERCHANT_CLOSED_CONFIRM");
        }
        LocalDateTime deadline = order.getMerchantClosedConfirmDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isBefore(deadline)) {
            throw new IllegalArgumentException("La ventana de confirmación venció");
        }

        LocalDateTime now = LocalDateTime.now();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledDate(now);
        order.setRider(null);
        clearIncidentFlowFields(order);
        planningTriggerPublisher.triggerForOrder(order);
        return order;
    }

    public Order resolveIncident(
        long poolId,
        long incidentId,
        Boolean applyPenalty,
        BigDecimal penaltyAmount,
        String notes,
        Authentication authentication
    ) {
        if (!poolAuthorization.canUpdatePool(authentication, poolId)) {
            throw new NotFoundException();
        }
        OrderIncident incident = incidentDao.findById(incidentId).orElseThrow(NotFoundException::new);
        Order order = incident.getOrder();
        if (order.getBusiness() == null
            || order.getBusiness().getPool() == null
            || !order.getBusiness().getPool().getId().equals(poolId)) {
            throw new NotFoundException();
        }

        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        incident.setResolvedBy(sub.orElse("admin"));

        if (Boolean.TRUE.equals(applyPenalty) && penaltyAmount != null && penaltyAmount.signum() > 0) {
            Rider rider = incident.getRider();
            if (rider != null) {
                riderPayAdjustmentService.recordIncidentPenalty(
                    rider,
                    order,
                    penaltyAmount,
                    notes != null ? notes : "Penalización por incidencia " + incident.getCode()
                );
            }
        }

        if (order.getStatus() == OrderStatus.RETURNING && order.getReturnConfirmedAt() == null) {
            return confirmReturn(
                order.getId(),
                new ConfirmReturnDTO(resolutionPolicy.defaultConfirmReturnAction(incident.getCode())),
                authentication
            );
        }
        return order;
    }

    public void processAddressCorrectionTimeout(Order order) {
        if (order.getStatus() != OrderStatus.AWAITING_ADDRESS_FIX) {
            return;
        }
        LocalDateTime deadline = order.getAddressCorrectionDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isAfter(deadline)) {
            return;
        }

        boolean pickedUp = order.getPickedUpDate() != null;
        LocalDateTime now = LocalDateTime.now();
        order.setAddressCorrectionDeadlineAt(null);

        if (pickedUp) {
            order.setStatus(OrderStatus.RETURNING);
            order.setReturnRequired(true);
            order.setCancelledDate(now);
            emailService.sendOrderReturningPending(
                order.getBusiness() != null ? order.getBusiness().getEmail() : null,
                order.getBusiness() != null && order.getBusiness().getPool() != null
                    ? order.getBusiness().getPool().getName()
                    : null,
                order.getId()
            );
        } else {
            order.setStatus(OrderStatus.CANCELLED);
            order.setCancelledDate(now);
            order.setRider(null);
            clearIncidentFlowFields(order);
            planningTriggerPublisher.triggerForOrder(order);
        }
    }

    public void processMerchantRemediationTimeout(Order order) {
        if (order.getStatus() != OrderStatus.AWAITING_MERCHANT_REMEDIATION) {
            return;
        }
        LocalDateTime deadline = order.getMerchantRemediationDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isAfter(deadline)) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledDate(now);
        order.setRider(null);
        order.setMerchantRemediationDeadlineAt(null);
        clearIncidentFlowFields(order);
        planningTriggerPublisher.triggerForOrder(order);
    }

    public void processMerchantClosedConfirmTimeout(Order order) {
        if (order.getStatus() != OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM) {
            return;
        }
        LocalDateTime deadline = order.getMerchantClosedConfirmDeadlineAt();
        if (deadline == null || !LocalDateTime.now().isAfter(deadline)) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledDate(now);
        order.setRider(null);
        clearIncidentFlowFields(order);
        planningTriggerPublisher.triggerForOrder(order);
    }

    private void applyCancelImmediate(Order order, LocalDateTime now) {
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledDate(now);
        order.setRider(null);
        clearIncidentFlowFields(order);
    }

    private void applyReturnToMerchant(Order order) {
        order.setStatus(OrderStatus.RETURNING);
        order.setReturnRequired(true);
    }

    private void applyReassignReady(Order order) {
        order.setRider(null);
        order.setStatus(OrderStatus.READY);
        order.setAssignedDate(null);
    }

    private void applyAwaitAddressFix(Order order, LocalDateTime now) {
        order.setStatus(OrderStatus.AWAITING_ADDRESS_FIX);
        order.setAddressCorrectionDeadlineAt(
            now.plusMinutes(incidentProperties.getAddressCorrectionWindowMinutes())
        );
    }

    private void applyAwaitMerchantRemediation(Order order, LocalDateTime now) {
        order.setStatus(OrderStatus.AWAITING_MERCHANT_REMEDIATION);
        order.setMerchantRemediationDeadlineAt(
            now.plusMinutes(incidentProperties.getMerchantRemediationWindowMinutes())
        );
    }

    private void applyAwaitMerchantClosedConfirm(Order order, LocalDateTime now) {
        order.setStatus(OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM);
        order.setMerchantClosedConfirmDeadlineAt(
            now.plusMinutes(incidentProperties.getMerchantClosedConfirmWindowMinutes())
        );
    }

    private void geocodeDestination(Order order) {
        Business business = order.getBusiness();
        String address = order.getDestinationAddress();
        if (address == null || address.isBlank() || !geoapifyGeocodeService.isConfigured()) {
            order.setGeocodeFailed(true);
            return;
        }
        var resolved = geoapifyGeocodeService.geocodeFirstLatLon(address);
        if (resolved.isEmpty()) {
            order.setGeocodeFailed(true);
            return;
        }
        double[] ll = resolved.get();
        if (business != null && business.getPool() != null) {
            try {
                poolGeoService.assertCoordinatesInsidePoolGeofence(business.getPool(), ll[0], ll[1]);
            } catch (IllegalArgumentException ex) {
                order.setGeocodeFailed(true);
                return;
            }
        }
        order.setDestinationLatitude(ll[0]);
        order.setDestinationLongitude(ll[1]);
        order.setGeocodeFailed(false);
    }

    private OrderIncident loadActiveIncident(Order order) {
        Long activeId = order.getActiveIncidentId();
        if (activeId != null) {
            return incidentDao.findById(activeId).orElseGet(() -> latestIncident(order));
        }
        return latestIncident(order);
    }

    private OrderIncident latestIncident(Order order) {
        return incidentDao.findLatestByOrderId(order.getId())
            .orElseThrow(() -> new IllegalArgumentException("No hay incidencia activa para el pedido"));
    }

    private void clearIncidentFlowFields(Order order) {
        order.setReturnRequired(false);
        order.setActiveIncidentId(null);
        order.setAddressCorrectionDeadlineAt(null);
        order.setMerchantRemediationDeadlineAt(null);
        order.setMerchantClosedConfirmDeadlineAt(null);
        order.setPreIncidentStatus(null);
    }

    private void assertMerchantOrAdminCanAct(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new NotFoundException();
        }
        if (order.getBusiness() != null && order.getBusiness().getPool() != null
            && poolAuthorization.canUpdatePool(authentication, order.getBusiness().getPool().getId())) {
            return;
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        Business business = order.getBusiness();
        if (sub.isPresent() && business != null && sub.get().equals(business.getAuthUserId())) {
            return;
        }
        throw new NotFoundException();
    }

    private void assertAssignedRider(Order order, Authentication authentication) {
        accessPolicy.assertCanReadOrder(order, authentication);
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            throw new NotFoundException();
        }
        Rider acting = riderDao.findByAuthUserId(sub.get()).orElseThrow(NotFoundException::new);
        if (order.getRider() == null || !order.getRider().getId().equals(acting.getId())) {
            throw new NotFoundException();
        }
    }
}
