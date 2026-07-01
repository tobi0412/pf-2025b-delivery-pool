package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.ConfirmReturnDTO;
import ar.edu.itba.backend.dto.CursorPageDTO;
import ar.edu.itba.backend.dto.CursorPages;
import ar.edu.itba.backend.dto.OrderIncidentCreateDTO;
import ar.edu.itba.backend.dto.OrderIncidentDTO;
import ar.edu.itba.backend.dto.ResolveIncidentDTO;
import ar.edu.itba.backend.dto.UpdateOrderDestinationDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderIncident;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.OrderIncidentDTOMapper;
import ar.edu.itba.backend.persistence.OrderIncidentJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.config.IncidentProperties;
import ar.edu.itba.backend.service.incident.IncidentLocationValidator;
import ar.edu.itba.backend.service.incident.IncidentOutcome;
import ar.edu.itba.backend.service.incident.IncidentResolutionPolicy;
import ar.edu.itba.backend.service.incident.OrderIncidentFollowUpService;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional
public class OrderIncidentService {

    private static final Set<OrderStatus> INCIDENT_ALLOWED_STATUSES =
        EnumSet.of(OrderStatus.ASSIGNED, OrderStatus.IN_TRAVEL);

    private final OrderJpaDao orderDao;
    private final RiderJpaDao riderDao;
    private final OrderIncidentJpaDao incidentDao;
    private final PoolAuthorization poolAuthorization;
    private final PoolPlanningTriggerPublisher planningTriggerPublisher;
    private final IncidentResolutionPolicy resolutionPolicy;
    private final IncidentLocationValidator locationValidator;
    private final IncidentProperties incidentProperties;
    private final OrderIncidentFollowUpService followUpService;

    public OrderIncidentService(
        OrderJpaDao orderDao,
        RiderJpaDao riderDao,
        OrderIncidentJpaDao incidentDao,
        PoolAuthorization poolAuthorization,
        PoolPlanningTriggerPublisher planningTriggerPublisher,
        IncidentResolutionPolicy resolutionPolicy,
        IncidentLocationValidator locationValidator,
        IncidentProperties incidentProperties,
        OrderIncidentFollowUpService followUpService
    ) {
        this.orderDao = orderDao;
        this.riderDao = riderDao;
        this.incidentDao = incidentDao;
        this.poolAuthorization = poolAuthorization;
        this.planningTriggerPublisher = planningTriggerPublisher;
        this.resolutionPolicy = resolutionPolicy;
        this.locationValidator = locationValidator;
        this.incidentProperties = incidentProperties;
        this.followUpService = followUpService;
    }

    public OrderIncidentDTO reportIncident(long orderId, OrderIncidentCreateDTO body, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertCanReportIncident(order, authentication);

        if (order.getStatus() == OrderStatus.RETURNING
            || order.getStatus() == OrderStatus.AWAITING_ADDRESS_FIX
            || order.getStatus() == OrderStatus.AWAITING_MERCHANT_REMEDIATION
            || order.getStatus() == OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM
            || order.getStatus() == OrderStatus.CANCELLED) {
            throw new IllegalArgumentException("El pedido ya tiene una incidencia en curso o está cerrado");
        }

        if (!INCIDENT_ALLOWED_STATUSES.contains(order.getStatus())) {
            throw new IllegalArgumentException(
                "Solo se pueden reportar incidencias en pedidos ASSIGNED o IN_TRAVEL"
            );
        }

        Rider rider = order.getRider();
        if (rider == null) {
            throw new IllegalArgumentException("El pedido no tiene rider asignado");
        }

        resolutionPolicy.validateAllowed(body.code(), order);
        if (body.code() == IncidentCode.MERCHANT_CLOSED) {
            locationValidator.assertRiderAtBusiness(
                order,
                body.riderLatitude(),
                body.riderLongitude(),
                incidentProperties.getMerchantClosedProximityMeters()
            );
        }

        OrderIncident incident = new OrderIncident();
        incident.setOrder(order);
        incident.setRider(rider);
        incident.setCode(body.code());
        incident.setNotes(body.notes());
        incident.setCreatedAt(LocalDateTime.now());
        incidentDao.save(incident);

        IncidentOutcome outcome = resolutionPolicy.resolve(body.code(), order);
        followUpService.applyOutcome(order, incident, outcome);
        followUpService.notifyAfterIncidentReported(order, incident);
        planningTriggerPublisher.triggerForOrder(order);

        return OrderIncidentDTOMapper.map(incident, order);
    }

    public Order confirmReturn(long orderId, ConfirmReturnDTO body, Authentication authentication) {
        return followUpService.confirmReturn(orderId, body, authentication);
    }

    public Order markAtMerchant(long orderId, Authentication authentication) {
        return followUpService.markAtMerchant(orderId, authentication);
    }

    public Order updateDestination(long orderId, UpdateOrderDestinationDTO body, Authentication authentication) {
        return followUpService.updateDestination(orderId, body, authentication);
    }

    public Order confirmRemediation(long orderId, Authentication authentication) {
        return followUpService.confirmRemediation(orderId, authentication);
    }

    public Order confirmMerchantOpen(long orderId, Authentication authentication) {
        return followUpService.confirmMerchantOpen(orderId, authentication);
    }

    public Order confirmMerchantClosed(long orderId, Authentication authentication) {
        return followUpService.confirmMerchantClosed(orderId, authentication);
    }

    public Order resolveIncident(
        long poolId,
        long incidentId,
        ResolveIncidentDTO body,
        Authentication authentication
    ) {
        return followUpService.resolveIncident(
            poolId,
            incidentId,
            body.applyPenalty(),
            body.penaltyAmount(),
            body.notes(),
            authentication
        );
    }

    @Transactional(readOnly = true)
    public CursorPageDTO<OrderIncidentDTO> listByPoolPage(
        long poolId,
        LocalDateTime from,
        LocalDateTime to,
        Long beforeId,
        int limit,
        Authentication authentication
    ) {
        if (!poolAuthorization.canViewPoolRoster(authentication, poolId)) {
            throw new NotFoundException();
        }
        int pageSize = Math.max(1, Math.min(limit, 50));
        var fetched = incidentDao.findByPoolId(poolId, from, to, beforeId, pageSize + 1);
        return CursorPages.fromList(
            fetched,
            pageSize,
            i -> i.getId(),
            incident -> OrderIncidentDTOMapper.map(incident, incident.getOrder())
        );
    }

    @Transactional(readOnly = true)
    public List<OrderIncidentDTO> listByPool(long poolId, LocalDateTime from, LocalDateTime to, Authentication authentication) {
        return listByPoolPage(poolId, from, to, null, 50, authentication).items();
    }

    private void assertCanReportIncident(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new NotFoundException();
        }
        if (order.getBusiness() != null && order.getBusiness().getPool() != null
            && poolAuthorization.canUpdatePool(authentication, order.getBusiness().getPool().getId())) {
            return;
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isPresent()) {
            Optional<Rider> acting = riderDao.findByAuthUserId(sub.get());
            if (acting.isPresent()
                && order.getRider() != null
                && order.getRider().getId().equals(acting.get().getId())) {
                return;
            }
        }
        throw new NotFoundException();
    }
}
