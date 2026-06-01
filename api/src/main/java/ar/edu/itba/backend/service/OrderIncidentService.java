package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.CursorPageDTO;
import ar.edu.itba.backend.dto.CursorPages;
import ar.edu.itba.backend.dto.OrderIncidentCreateDTO;
import ar.edu.itba.backend.dto.OrderIncidentDTO;
import ar.edu.itba.backend.exception.NotFoundException;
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

    public OrderIncidentService(
        OrderJpaDao orderDao,
        RiderJpaDao riderDao,
        OrderIncidentJpaDao incidentDao,
        PoolAuthorization poolAuthorization,
        PoolPlanningTriggerPublisher planningTriggerPublisher
    ) {
        this.orderDao = orderDao;
        this.riderDao = riderDao;
        this.incidentDao = incidentDao;
        this.poolAuthorization = poolAuthorization;
        this.planningTriggerPublisher = planningTriggerPublisher;
    }

    public OrderIncidentDTO reportIncident(long orderId, OrderIncidentCreateDTO body, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertCanReportIncident(order, authentication);

        if (!INCIDENT_ALLOWED_STATUSES.contains(order.getStatus())) {
            throw new IllegalArgumentException(
                "Solo se pueden reportar incidencias en pedidos ASSIGNED o IN_TRAVEL"
            );
        }

        Rider rider = order.getRider();
        if (rider == null) {
            throw new IllegalArgumentException("El pedido no tiene rider asignado");
        }

        OrderIncident incident = new OrderIncident();
        incident.setOrder(order);
        incident.setRider(rider);
        incident.setCode(body.code());
        incident.setNotes(body.notes());
        incident.setCreatedAt(LocalDateTime.now());
        incidentDao.save(incident);

        LocalDateTime now = LocalDateTime.now();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledDate(now);
        order.setRider(null);

        planningTriggerPublisher.triggerForOrder(order);

        return OrderIncidentDTOMapper.map(incident);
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
            OrderIncidentDTOMapper::map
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
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        if (order.getBusiness() != null && order.getBusiness().getPool() != null
            && poolAuthorization.canUpdatePool(authentication, order.getBusiness().getPool().getId())) {
            return;
        }
        // Misma regla que AuthService.buildOrderAccessFilter: rider vinculado por auth_user_id,
        // sin depender de ROLE_RIDER en el JWT (p. ej. app_role BUSINESS con cuenta enlazada).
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
