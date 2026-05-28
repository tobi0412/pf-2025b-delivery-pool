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
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Transactional
@Service
public class OrderService {

    private final OrderJpaDao orderDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final PaymentService paymentService;
    private final PoolService poolService;
    private final ApplicationEventPublisher eventPublisher;
    private final PlanningProperties planningProperties;
    private final GeoapifyGeocodeService geoapifyGeocodeService;
    private final NotificationService notificationService;
    private final SettlementGraceService settlementGraceService;
    private final RiderAssignmentEligibilityService riderEligibilityService;

    public OrderService(
        OrderJpaDao orderDao,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao,
        PaymentService paymentService,
        PoolService poolService,
        ApplicationEventPublisher eventPublisher,
        PlanningProperties planningProperties,
        GeoapifyGeocodeService geoapifyGeocodeService,
        NotificationService notificationService,
        SettlementGraceService settlementGraceService,
        RiderAssignmentEligibilityService riderEligibilityService
    ) {
        this.orderDao = orderDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.paymentService = paymentService;
        this.poolService = poolService;
        this.eventPublisher = eventPublisher;
        this.planningProperties = planningProperties;
        this.geoapifyGeocodeService = geoapifyGeocodeService;
        this.notificationService = notificationService;
        this.settlementGraceService = settlementGraceService;
        this.riderEligibilityService = riderEligibilityService;
    }

    public List<Order> getOrders(OrderStatus status, Long businessId, Long riderId, AuthUserIds.OrderAccessFilter filter) {
        if (filter.actingRiderId() != null) {
            if (filter.actingRiderId() == -1L) {
                return List.of();
            }
            return orderDao.findForRiderScope(status, filter.actingRiderId(), filter.actingRiderPoolId(), 0, 100);
        }
        List<Long> restrict = filter.restrictBusinessIds();
        if (restrict != null) {
            if (restrict.isEmpty()) {
                return List.of();
            }
            return orderDao.findAll(status, null, null, riderId, restrict, 0, 100);
        }
        return orderDao.findAll(status, null, businessId, riderId, null, 0, 100);
    }

    private static final int MAX_PAGE_SIZE = 50;

    @Transactional
    public OrderPageDTO getOrdersPage(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        AuthUserIds.OrderAccessFilter filter,
        int page,
        int size
    ) {
        if (page < 0) {
            throw new IllegalArgumentException("page debe ser >= 0.");
        }
        int pageSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int offset = page * pageSize;

        long total;
        List<Order> orders;
        if (filter.actingRiderId() != null) {
            if (filter.actingRiderId() == -1L) {
                return emptyPage(page, pageSize);
            }
            total = 0;
            orders = orderDao.findForRiderScope(status, filter.actingRiderId(), filter.actingRiderPoolId(), offset, pageSize);
        } else {
            List<Long> restrict = filter.restrictBusinessIds();
            if (restrict != null) {
                if (restrict.isEmpty()) {
                    return emptyPage(page, pageSize);
                }
                total = orderDao.countOrders(status, statuses, null, riderId, restrict);
                orders = orderDao.findAll(status, statuses, null, riderId, restrict, offset, pageSize);
            } else {
                total = orderDao.countOrders(status, statuses, businessId, riderId, null);
                orders = orderDao.findAll(status, statuses, businessId, riderId, null, offset, pageSize);
            }
        }

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / pageSize);
        List<OrderDTO> content = orders.stream().map(OrderDTOMapper::map).toList();
        return new OrderPageDTO(content, total, page, pageSize, totalPages);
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

    @Transactional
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
            poolService.assertCoordinatesInsidePoolGeofence(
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

        geocodeDestinationIfNeeded(order, business);

        Order saved = orderDao.create(order);
        maybePromoteToReadyOnCreate(saved);
        return saved;
    }

    /**
     * Ajusta fechas del pedido para simulación comprimida (solo bench).
     */
    public Order patchSimulationTimestamps(
        long orderId,
        Instant creationDate,
        Instant estimatedReadyTime,
        Authentication authentication
    ) {
        if (!planningProperties.isBenchMode()) {
            throw new IllegalStateException("APP_PLANNING_BENCH_MODE requerido para simulation-timestamps");
        }
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertCanReadOrder(order, authentication);
        if (creationDate != null) {
            order.setCreationDate(EstimatedReadyTimeUtc.toStored(creationDate));
        }
        if (estimatedReadyTime != null) {
            order.setEstimatedReadyTime(EstimatedReadyTimeUtc.toStored(estimatedReadyTime));
        }
        return order;
    }

    /**
     * Borra pedidos DELIVERED/CANCELLED del pool (reset optimizer-bench; solo bench mode).
     */
    public int purgeTerminalOrdersForPool(long poolId) {
        if (!planningProperties.isBenchMode()) {
            throw new IllegalStateException("APP_PLANNING_BENCH_MODE requerido para bench purge");
        }
        poolService.getPool(poolId);
        return orderDao.purgeTerminalOrdersForPool(poolId);
    }

    /**
     * Marca el pedido listo para asignación (comercio/admin). PENDING → READY.
     */
    public Order markReady(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertCanReadOrder(order, authentication);
        assertBusinessCanMarkReady(order, authentication);
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new IllegalArgumentException("Solo se puede marcar listo un pedido en estado PENDING");
        }
        if (!isEligibleForPlanning(order)) {
            throw new IllegalArgumentException(
                "El pedido necesita dirección geocodificada antes de marcarlo listo"
            );
        }
        promoteToReady(order);
        return order;
    }

    /**
     * Usado por el scheduler de promoción automática.
     *
     * @return true si pasó a READY
     */
    public boolean promoteToReady(long orderId) {
        Order order = orderDao.findById(orderId).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.PENDING) {
            return false;
        }
        if (!isEligibleForPlanning(order)) {
            return false;
        }
        promoteToReady(order);
        return true;
    }

    private void maybePromoteToReadyOnCreate(Order order) {
        if (EstimatedReadyTimeUtc.isDue(order.getEstimatedReadyTime()) && isEligibleForPlanning(order)) {
            promoteToReady(order);
        }
    }

    private void promoteToReady(Order order) {
        order.setStatus(OrderStatus.READY);
        Business business = order.getBusiness();
        if (business != null && business.getPool() != null && isEligibleForPlanning(order)) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(business.getPool().getId()));
        }
    }

    private void assertBusinessCanMarkReady(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            throw new IllegalArgumentException("El repartidor no puede marcar pedidos como listos");
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        Business b = order.getBusiness();
        if (sub.isEmpty() || b == null || b.getAuthUserId() == null || !sub.get().equals(b.getAuthUserId())) {
            throw new NotFoundException();
        }
    }

    /**
     * Reintento manual de geocode (spec 005) — soporte vía API, no expuesto en UI.
     */
    public Order retryGeocode(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertCanReadOrder(order, authentication);
        retryGeocodeInternal(order);
        if (order.getStatus() == OrderStatus.READY
            && order.getBusiness() != null
            && order.getBusiness().getPool() != null
            && isEligibleForPlanning(order)) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(order.getBusiness().getPool().getId()));
        } else if (order.getStatus() == OrderStatus.PENDING) {
            maybePromoteToReadyOnCreate(order);
        }
        return order;
    }

    /**
     * Reintenta geocode de pedidos PENDING con coords pendientes (job de respaldo spec 005).
     */
    public int retryPendingGeocodeCandidates() {
        List<Order> candidates = orderDao.findPendingGeocodeRetryCandidates(50);
        Set<Long> poolIds = new HashSet<>();
        int resolved = 0;
        for (Order order : candidates) {
            if (retryGeocodeInternal(order)) {
                resolved++;
                if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
                    poolIds.add(order.getBusiness().getPool().getId());
                }
            }
        }
        for (Long poolId : poolIds) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(poolId));
        }
        return resolved;
    }

    private boolean retryGeocodeInternal(Order order) {
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null
            && !Boolean.TRUE.equals(order.getGeocodeFailed())) {
            return false;
        }
        order.setGeocodeFailed(false);
        geocodeDestinationIfNeeded(order, order.getBusiness());
        return isEligibleForPlanning(order);
    }

    private void geocodeDestinationIfNeeded(Order order, Business business) {
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null) {
            return;
        }
        String address = order.getDestinationAddress();
        if (address == null || address.isBlank()) {
            return;
        }
        if (!geoapifyGeocodeService.isConfigured()) {
            order.setGeocodeFailed(true);
            return;
        }
        var resolved = geoapifyGeocodeService.geocodeFirstLatLon(address);
        if (resolved.isEmpty()) {
            order.setGeocodeFailed(true);
            return;
        }
        double[] ll = resolved.get();
        if (business.getPool() != null) {
            try {
                poolService.assertCoordinatesInsidePoolGeofence(business.getPool(), ll[0], ll[1]);
            } catch (IllegalArgumentException ex) {
                order.setGeocodeFailed(true);
                return;
            }
        }
        order.setDestinationLatitude(ll[0]);
        order.setDestinationLongitude(ll[1]);
        order.setGeocodeFailed(false);
    }

    private static boolean isEligibleForPlanning(Order order) {
        return order.getDestinationLatitude() != null
            && order.getDestinationLongitude() != null
            && !Boolean.TRUE.equals(order.getGeocodeFailed());
    }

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
        Order order = orderDao.findById(id)
            .orElseThrow(NotFoundException::new);
        assertCanReadOrder(order, authentication);
        return order;
    }

    /** Completa destino lat/lon si faltaban. Requiere usuario autenticado con mismo acceso que ver el pedido. */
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
        assertCanReadOrder(order, authentication);
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null) {
            return order;
        }
        Business business = order.getBusiness();
        if (business != null && business.getPool() != null) {
            poolService.assertCoordinatesInsidePoolGeofence(
                business.getPool(),
                latitude,
                longitude
            );
        }
        order.setDestinationLatitude(latitude);
        order.setDestinationLongitude(longitude);
        return order;
    }

    private void assertCanReadOrder(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            Rider rider = riderJpaDao.findByAuthUserId(sub.get()).orElseThrow(NotFoundException::new);
            if (order.getRider() != null && order.getRider().getId().equals(rider.getId())) {
                return;
            }
            if ((order.getStatus() == OrderStatus.PENDING || order.getStatus() == OrderStatus.READY)
                && samePool(rider, order)) {
                return;
            }
            throw new NotFoundException();
        }
        Business b = order.getBusiness();
        if (b != null && sub.get().equals(b.getAuthUserId())) {
            return;
        }
        throw new NotFoundException();
    }

    private boolean samePool(Rider rider, Order order) {
        if (rider.getPool() == null || order.getBusiness() == null || order.getBusiness().getPool() == null) {
            return false;
        }
        return rider.getPool().getId().equals(order.getBusiness().getPool().getId());
    }

    @Transactional
    public Order setStatus(long id, OrderStatus newStatus, Authentication authentication) {
        Order order = orderDao.findById(id).orElseThrow(NotFoundException::new);
        assertCanReadOrder(order, authentication);
        OrderStatus current = order.getStatus();
        assertTransition(current, newStatus);
        assertRoleAllowsStatusChange(order, newStatus, authentication);

        if (newStatus == OrderStatus.ASSIGNED && (current == OrderStatus.PENDING || current == OrderStatus.READY)) {
            throw new IllegalArgumentException("Use POST /api/orders/{id}/assign/{riderId} para asignar");
        }

        if (newStatus == OrderStatus.READY && current == OrderStatus.PENDING) {
            if (!isEligibleForPlanning(order)) {
                throw new IllegalArgumentException(
                    "El pedido necesita dirección geocodificada antes de marcarlo listo"
                );
            }
            promoteToReady(order);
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
                eventPublisher.publishEvent(new PoolPlanningTriggerEvent(b.getPool().getId()));
            }
        }

        if (newStatus == OrderStatus.CANCELLED) {
            Business b = order.getBusiness();
            if (b != null && b.getPool() != null) {
                eventPublisher.publishEvent(new PoolPlanningTriggerEvent(b.getPool().getId()));
            }
        }

        return order;
    }

    private void assertRoleAllowsStatusChange(Order order, OrderStatus to, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isPresent()) {
            var linkedRider = riderJpaDao.findByAuthUserId(sub.get());
            if (linkedRider.isPresent()) {
                Rider rider = linkedRider.get();
                if (order.getRider() == null || !order.getRider().getId().equals(rider.getId())) {
                    throw new NotFoundException();
                }
                if (to == OrderStatus.CANCELLED) {
                    throw new IllegalArgumentException("El repartidor no puede cancelar el pedido");
                }
                if (to == OrderStatus.IN_TRAVEL || to == OrderStatus.DELIVERED) {
                    return;
                }
                throw new IllegalArgumentException("Transición no permitida para el repartidor");
            }
        }
        Business b = order.getBusiness();
        if (sub.isEmpty() || b == null || !sub.get().equals(b.getAuthUserId())) {
            throw new NotFoundException();
        }
        if (to == OrderStatus.READY) {
            return;
        }
        if (to == OrderStatus.IN_TRAVEL || to == OrderStatus.DELIVERED) {
            throw new IllegalArgumentException("Solo el repartidor asignado puede iniciar viaje o marcar entregado");
        }
    }

    private void assertTransition(OrderStatus from, OrderStatus to) {
        if (from == to) {
            return;
        }
        Set<OrderStatus> allowed = switch (from) {
            case PENDING -> EnumSet.of(OrderStatus.READY, OrderStatus.CANCELLED);
            case READY -> EnumSet.of(OrderStatus.CANCELLED);
            case ASSIGNED -> EnumSet.of(OrderStatus.IN_TRAVEL, OrderStatus.CANCELLED);
            case IN_TRAVEL -> EnumSet.of(OrderStatus.DELIVERED);
            default -> EnumSet.noneOf(OrderStatus.class);
        };
        if (!allowed.contains(to)) {
            throw new IllegalArgumentException("Transición de estado no permitida: " + from + " -> " + to);
        }
    }

    @Transactional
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
            enforceOperationRadius(business, rider);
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

    private void enforceOperationRadius(Business business, Rider rider) {
        var pool = business.getPool();
        if (pool == null || pool.getOperationRadiusMeters() == null) {
            return;
        }
        if (business.getLatitude() == null || business.getLongitude() == null
            || rider.getLatitude() == null || rider.getLongitude() == null) {
            return;
        }
        double d = GeoUtils.distanceMeters(
            business.getLatitude(),
            business.getLongitude(),
            rider.getLatitude(),
            rider.getLongitude()
        );
        if (d > pool.getOperationRadiusMeters()) {
            throw new IllegalArgumentException(
                "El rider está fuera del radio operativo del pool (" + pool.getOperationRadiusMeters() + " m)"
            );
        }
    }

    /**
     * Pools con auto-assign: sin asignación manual por comercio ni rider (spec 001 / pool-operativa.md).
     */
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
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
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
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            throw new NotFoundException();
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        Business b = order.getBusiness();
        if (sub.isEmpty() || b == null || b.getAuthUserId() == null || !sub.get().equals(b.getAuthUserId())) {
            throw new NotFoundException();
        }
    }
}
