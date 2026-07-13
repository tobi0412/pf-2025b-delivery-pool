package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.dto.OrderPageDTO;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderIncident;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderIncidentJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.incident.OrderIncidentFollowUpService;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Transactional
@Service
public class OrderService {

    private static final int MAX_PAGE_SIZE = 50;

    private final OrderJpaDao orderDao;
    private final OrderIncidentJpaDao orderIncidentDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final PaymentService paymentService;
    private final PoolGeoService poolGeoService;
    private final PoolPlanningTriggerPublisher planningTriggerPublisher;
    private final PlanningProperties planningProperties;
    private final NotificationService notificationService;
    private final SettlementGraceService settlementGraceService;
    private final RiderAssignmentEligibilityService riderEligibilityService;
    private final OrderAccessPolicy accessPolicy;
    private final OrderGeocodingService geocodingService;
    private final OrderStatusTransitionPolicy statusTransitionPolicy;
    private final OrderAssignmentValidator assignmentValidator;
    private final OrderQuerySupport querySupport;
    private final PoolAuthorization poolAuthorization;
    private final OrderIncidentFollowUpService incidentFollowUpService;

    public OrderService(
        OrderJpaDao orderDao,
        OrderIncidentJpaDao orderIncidentDao,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao,
        PaymentService paymentService,
        PoolGeoService poolGeoService,
        PoolPlanningTriggerPublisher planningTriggerPublisher,
        PlanningProperties planningProperties,
        NotificationService notificationService,
        SettlementGraceService settlementGraceService,
        RiderAssignmentEligibilityService riderEligibilityService,
        OrderAccessPolicy accessPolicy,
        OrderGeocodingService geocodingService,
        OrderStatusTransitionPolicy statusTransitionPolicy,
        OrderAssignmentValidator assignmentValidator,
        OrderQuerySupport querySupport,
        PoolAuthorization poolAuthorization,
        OrderIncidentFollowUpService incidentFollowUpService
    ) {
        this.orderDao = orderDao;
        this.orderIncidentDao = orderIncidentDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.paymentService = paymentService;
        this.poolGeoService = poolGeoService;
        this.planningTriggerPublisher = planningTriggerPublisher;
        this.planningProperties = planningProperties;
        this.notificationService = notificationService;
        this.settlementGraceService = settlementGraceService;
        this.riderEligibilityService = riderEligibilityService;
        this.accessPolicy = accessPolicy;
        this.geocodingService = geocodingService;
        this.statusTransitionPolicy = statusTransitionPolicy;
        this.assignmentValidator = assignmentValidator;
        this.querySupport = querySupport;
        this.poolAuthorization = poolAuthorization;
        this.incidentFollowUpService = incidentFollowUpService;
    }

    public List<Order> getOrders(OrderStatus status, Long businessId, Long riderId, AuthUserIds.OrderAccessFilter filter) {
        processExpiredIncidentWindows();
        return querySupport.queryList(status, businessId, riderId, filter);
    }

    public OrderPageDTO getOrdersPage(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        AuthUserIds.OrderAccessFilter filter,
        int page,
        int size
    ) {
        return getOrdersPage(status, statuses, businessId, riderId, filter, page, size, null, null, null);
    }

    public OrderPageDTO getOrdersPage(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        AuthUserIds.OrderAccessFilter filter,
        int page,
        int size,
        String searchQuery,
        String sortBy,
        String sortDir
    ) {
        if (page < 0) {
            throw new IllegalArgumentException("page debe ser >= 0.");
        }
        processExpiredIncidentWindows();
        int pageSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int offset = page * pageSize;

        OrderQuerySupport.QueryResult result = querySupport.query(
            status, statuses, businessId, riderId, filter, offset, pageSize, true, searchQuery, sortBy, sortDir
        );
        if (result.orders().isEmpty() && result.total() != null && result.total() == 0L) {
            return emptyPage(page, pageSize);
        }

        long total = result.total() != null ? result.total() : 0L;
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / pageSize);
        List<OrderDTO> content = toOrderDtos(result.orders());
        return new OrderPageDTO(content, total, page, pageSize, totalPages);
    }

    @Transactional(readOnly = true)
    public OrderDTO toOrderDto(Order order) {
        if (!needsIncidentInDto(order.getStatus())) {
            return OrderDTOMapper.map(order);
        }
        return OrderDTOMapper.map(order, resolveIncidentForDto(order));
    }

    @Transactional(readOnly = true)
    public List<OrderDTO> toOrderDtos(List<Order> orders) {
        if (orders.isEmpty()) {
            return List.of();
        }
        List<Long> incidentOrderIds = orders.stream()
            .filter(order -> needsIncidentInDto(order.getStatus()))
            .map(Order::getId)
            .toList();
        Map<Long, OrderIncident> incidentsByOrder =
            orderIncidentDao.findLatestByOrderIds(incidentOrderIds);
        return orders.stream()
            .map(order -> {
                OrderIncident incident = needsIncidentInDto(order.getStatus())
                    ? resolveIncidentForDto(order, incidentsByOrder)
                    : null;
                return OrderDTOMapper.map(order, incident);
            })
            .toList();
    }

    private static boolean needsIncidentInDto(OrderStatus status) {
        return status == OrderStatus.CANCELLED
            || status == OrderStatus.RETURNING
            || status == OrderStatus.AWAITING_ADDRESS_FIX
            || status == OrderStatus.AWAITING_MERCHANT_REMEDIATION
            || status == OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM;
    }

    private OrderIncident resolveIncidentForDto(Order order) {
        return resolveIncidentForDto(order, Map.of());
    }

    private OrderIncident resolveIncidentForDto(Order order, Map<Long, OrderIncident> batchByOrderId) {
        Long activeId = order.getActiveIncidentId();
        if (activeId != null) {
            Optional<OrderIncident> active = orderIncidentDao.findById(activeId);
            if (active.isPresent()) {
                return active.get();
            }
        }
        OrderIncident fromBatch = batchByOrderId.get(order.getId());
        if (fromBatch != null) {
            return fromBatch;
        }
        return orderIncidentDao.findLatestByOrderId(order.getId()).orElse(null);
    }

    private static OrderPageDTO emptyPage(int page, int size) {
        return new OrderPageDTO(List.of(), 0, page, size, 0);
    }

    public static List<OrderStatus> parseStatusesParam(String statusesParam) {
        if (statusesParam == null || statusesParam.isBlank()) {
            return null;
        }
        List<OrderStatus> parsed = new ArrayList<>();
        for (String part : statusesParam.split(",")) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            parsed.add(OrderStatus.valueOf(trimmed));
        }
        return parsed.isEmpty() ? null : parsed;
    }

    public Order createOrder(OrderCreateDTO orderDTO, Authentication authentication) {
        if (authentication != null && AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            throw new NotFoundException();
        }
        Optional<String> authUserId = AuthUserIds.jwtSubject(authentication);
        Business business = businessJpaDao.findById(orderDTO.businessId())
            .orElseThrow(() -> new NotFoundException("No se encontró un negocio con ID: " + orderDTO.businessId()));

        if (authUserId.isPresent()) {
            String sub = authUserId.get();
            if (business.getAuthUserId() == null || !business.getAuthUserId().equals(sub)) {
                throw new NotFoundException();
            }
        }

        if (Boolean.FALSE.equals(business.getActive())) {
            throw new IllegalArgumentException("El negocio no está activo");
        }

        if (orderDTO.destinationLatitude() != null
            && orderDTO.destinationLongitude() != null
            && business.getPool() != null) {
            poolGeoService.assertCoordinatesInsidePoolGeofence(
                business.getPool(),
                orderDTO.destinationLatitude(),
                orderDTO.destinationLongitude()
            );
        }

        Order order = new Order();
        order.setDescription(orderDTO.description());
        order.setDestinationAddress(orderDTO.destinationAddress());
        order.setDestinationLatitude(orderDTO.destinationLatitude());
        order.setDestinationLongitude(orderDTO.destinationLongitude());
        order.setStatus(OrderStatus.PENDING);
        order.setBusiness(business);
        order.setRider(null);
        order.setAmount(orderDTO.amount());
        order.setCreationDate(LocalDateTime.now());
        order.setAssignedDate(null);
        order.setDeliveredDate(null);
        order.setNotes(orderDTO.notes() != null ? orderDTO.notes() : "");
        order.setClientPhone(orderDTO.clientPhone());
        order.setEstimatedReadyTime(EstimatedReadyTimeUtc.toStored(orderDTO.estimatedReadyTime()));
        order.setPaymentMethod(orderDTO.paymentMethod());
        order.setGeocodeFailed(false);

        geocodingService.geocodeDestinationIfNeeded(order, business);

        Order saved = orderDao.create(order);
        statusTransitionPolicy.maybePromoteToReadyOnCreate(saved);
        return saved;
    }

    public Order markReady(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        accessPolicy.assertCanReadOrder(order, authentication);
        accessPolicy.assertBusinessCanMarkReady(order, authentication);
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new IllegalArgumentException("Solo se puede marcar listo un pedido en estado PENDING");
        }
        if (!OrderStatusTransitionPolicy.isEligibleForPlanning(order)) {
            throw new IllegalArgumentException(
                "El pedido necesita dirección geocodificada antes de marcarlo listo"
            );
        }
        statusTransitionPolicy.promoteToReady(order);
        return order;
    }

    public boolean promoteToReady(long orderId) {
        Order order = orderDao.findById(orderId).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.PENDING) {
            return false;
        }
        if (!OrderStatusTransitionPolicy.isEligibleForPlanning(order)) {
            return false;
        }
        statusTransitionPolicy.promoteToReady(order);
        return true;
    }

    public Order retryGeocode(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        accessPolicy.assertCanReadOrder(order, authentication);
        geocodingService.retryGeocodeInternal(order);
        geocodingService.afterManualRetry(order);
        return order;
    }

    public int retryPendingGeocodeCandidates() {
        return geocodingService.retryPendingGeocodeCandidates();
    }

    @Transactional(readOnly = true)
    public List<Order> getPendingOrders(AuthUserIds.OrderAccessFilter filter) {
        if (filter.actingRiderId() != null) {
            if (filter.actingRiderId() == -1L) {
                return List.of();
            }
            return orderDao.findForRiderScope(OrderStatus.READY, filter.actingRiderId(), filter.actingRiderPoolId(), 0, 100);
        }
        List<Long> restrict = filter.restrictBusinessIds();
        if (restrict != null) {
            if (restrict.isEmpty()) {
                return List.of();
            }
            return orderDao.findAll(OrderStatus.READY, null, null, null, restrict, 0, 100);
        }
        return orderDao.findByStatus(OrderStatus.READY);
    }

    public Order getOrder(long id, Authentication authentication) {
        processExpiredIncidentWindows();
        Order order = orderDao.findById(id)
            .orElseThrow(NotFoundException::new);
        accessPolicy.assertCanReadOrder(order, authentication);
        return order;
    }

    private void processExpiredIncidentWindows() {
        boolean changed = false;
        LocalDateTime now = LocalDateTime.now();
        for (Order order : orderDao.findAwaitingAddressFixExpired(now, 50)) {
            incidentFollowUpService.processAddressCorrectionTimeout(order);
            changed = true;
        }
        for (Order order : orderDao.findAwaitingMerchantRemediationExpired(now, 50)) {
            incidentFollowUpService.processMerchantRemediationTimeout(order);
            changed = true;
        }
        for (Order order : orderDao.findAwaitingMerchantClosedConfirmExpired(now, 50)) {
            incidentFollowUpService.processMerchantClosedConfirmTimeout(order);
            changed = true;
        }
        if (changed) {
            orderDao.flush();
        }
    }

    public Order persistDestinationCoordinatesIfMissing(
        long orderId,
        double latitude,
        double longitude,
        Authentication authentication
    ) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new NotFoundException();
        }
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        accessPolicy.assertCanReadOrder(order, authentication);
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null) {
            return order;
        }
        Business business = order.getBusiness();
        if (business != null && business.getPool() != null) {
            poolGeoService.assertCoordinatesInsidePoolGeofence(
                business.getPool(),
                latitude,
                longitude
            );
        }
        order.setDestinationLatitude(latitude);
        order.setDestinationLongitude(longitude);
        return order;
    }

    public Order setStatus(long id, OrderStatus newStatus, Authentication authentication) {
        Order order = orderDao.findById(id).orElseThrow(NotFoundException::new);
        accessPolicy.assertCanReadOrder(order, authentication);
        OrderStatus current = order.getStatus();
        accessPolicy.assertTransition(current, newStatus);
        accessPolicy.assertRoleAllowsStatusChange(order, newStatus, authentication);

        if (newStatus == OrderStatus.RETURNING
            || newStatus == OrderStatus.AWAITING_ADDRESS_FIX
            || newStatus == OrderStatus.AWAITING_MERCHANT_REMEDIATION
            || newStatus == OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM) {
            throw new IllegalArgumentException("Use los endpoints de incidencia para este cambio de estado");
        }

        if (newStatus == OrderStatus.ASSIGNED && (current == OrderStatus.PENDING || current == OrderStatus.READY)) {
            throw new IllegalArgumentException("Use POST /api/orders/{id}/assign/{riderId} para asignar");
        }

        if (newStatus == OrderStatus.READY && current == OrderStatus.PENDING) {
            if (!OrderStatusTransitionPolicy.isEligibleForPlanning(order)) {
                throw new IllegalArgumentException(
                    "El pedido necesita dirección geocodificada antes de marcarlo listo"
                );
            }
            statusTransitionPolicy.promoteToReady(order);
            return order;
        }

        if (newStatus == OrderStatus.DELIVERED) {
            if (order.getRider() == null) {
                throw new IllegalArgumentException("No hay rider asignado para marcar como entregado");
            }
        }

        order.setStatus(newStatus);
        LocalDateTime now = LocalDateTime.now();

        if (newStatus == OrderStatus.IN_TRAVEL && order.getPickedUpDate() == null) {
            if (order.getRider() != null) {
                settlementGraceService.assertPickupAllowed(order, order.getRider());
            }
            order.setPickedUpDate(now);
        }
        if (newStatus == OrderStatus.CANCELLED && order.getCancelledDate() == null) {
            order.setCancelledDate(now);
        }
        if (newStatus == OrderStatus.DELIVERED && order.getDeliveredDate() == null) {
            order.setDeliveredDate(now);
            paymentService.applyCashCollectionOnDelivery(order, order.getRider());
        }

        if (newStatus == OrderStatus.DELIVERED) {
            Business b = order.getBusiness();
            if (b != null && b.getPool() != null) {
                planningTriggerPublisher.triggerForPool(b.getPool().getId());
            }
        }

        if (newStatus == OrderStatus.CANCELLED) {
            Business b = order.getBusiness();
            if (b != null && b.getPool() != null) {
                planningTriggerPublisher.triggerForPool(b.getPool().getId());
            }
        }

        return order;
    }

    public Order assignRider(long orderId, long riderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertManualAssignPermitted(order, authentication);
        assertBusinessCanAssign(order, authentication);
        if (order.getStatus() != OrderStatus.READY) {
            throw new IllegalArgumentException("Solo se pueden asignar riders a pedidos READY (marcar listo antes)");
        }
        if (order.getRider() != null) {
            throw new IllegalArgumentException("El pedido ya tiene un rider asignado");
        }

        Rider rider = riderJpaDao.findById(riderId)
            .orElseThrow(() -> new NotFoundException("No se encontró un rider con ID: " + riderId));

        Business business = order.getBusiness();
        if (!Boolean.TRUE.equals(rider.getActive())) {
            throw new IllegalArgumentException("El rider no está activo");
        }
        if (business.getPool() != null
            && !riderEligibilityService.isOnShift(rider, LocalDateTime.now())) {
            throw new IllegalArgumentException("El rider no tiene check-in activo en un turno");
        }

        if (business.getPool() != null) {
            if (rider.getPool() == null || !rider.getPool().getId().equals(business.getPool().getId())) {
                throw new IllegalArgumentException("El rider debe pertenecer al mismo pool que el negocio");
            }
            assignmentValidator.enforceOperationRadius(business, rider);
        }

        if (Boolean.TRUE.equals(rider.getCashSettlementBlocked())) {
            throw new IllegalArgumentException("El rider tiene liquidaciones pendientes y no puede recibir pedidos");
        }

        if (order.getPaymentMethod() != null && "CASH".equalsIgnoreCase(order.getPaymentMethod().trim())) {
            BigDecimal orderAmount = order.getAmount() != null ? order.getAmount() : BigDecimal.ZERO;
            long pickupBusinessId = order.getBusiness() != null ? order.getBusiness().getId() : 0L;
            var cashReject = settlementGraceService.rejectCashPairReason(
                rider,
                pickupBusinessId,
                orderAmount,
                order.getPaymentMethod()
            );
            if (cashReject.isPresent()) {
                throw new IllegalArgumentException(
                    "cash_limit".equals(cashReject.get())
                        ? "El rider superaría el límite de efectivo con este pedido en efectivo"
                        : "El rider debe rendir efectivo en el comercio indicado antes de recibir este pedido"
                );
            }
        }

        order.setRider(rider);
        order.setStatus(OrderStatus.ASSIGNED);
        order.setAssignedDate(LocalDateTime.now());

        notificationService.notifyOrderAssigned(rider, order);
        return order;
    }

    private void assertManualAssignPermitted(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            throw new ConflictException(
                "Los repartidores del pool no pueden tomar pedidos manualmente; la asignación es automática."
            );
        }
        Business business = order.getBusiness();
        if (business == null || business.getPool() == null || !planningProperties.isAutoAssignEnabled()) {
            return;
        }
        if (poolAuthorization.isPoolAdmin(authentication, business.getPool().getId())) {
            if (!planningProperties.isPoolAllowAdminManualAssign()) {
                throw new ConflictException(
                    "Asignación manual deshabilitada para pools con asignación automática."
                );
            }
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_BUSINESS")) {
            throw new ConflictException(
                "Este pedido pertenece a un pool con asignación automática; use la planificación del sistema."
            );
        }
    }

    private void assertBusinessCanAssign(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            throw new NotFoundException();
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        Business b = order.getBusiness();
        if (b != null && b.getPool() != null
            && poolAuthorization.isPoolAdmin(authentication, b.getPool().getId())) {
            return;
        }
        if (sub.isEmpty() || b == null || b.getAuthUserId() == null || !sub.get().equals(b.getAuthUserId())) {
            throw new NotFoundException();
        }
    }
}
