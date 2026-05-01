package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.EnumSet;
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

    public OrderService(OrderJpaDao orderDao, BusinessJpaDao businessJpaDao, RiderJpaDao riderJpaDao, PaymentService paymentService) {
        this.orderDao = orderDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.paymentService = paymentService;
    }

    public List<Order> getOrders(OrderStatus status, Long businessId, Long riderId, AuthUserIds.OrderAccessFilter filter) {
        List<Long> restrict = filter.restrictBusinessIds();
        if (restrict != null) {
            if (restrict.isEmpty()) {
                return List.of();
            }
            return orderDao.findAll(status, null, riderId, restrict, 0, 100);
        }
        return orderDao.findAll(status, businessId, riderId, null, 0, 100);
    }

    @Transactional
    public Order createOrder(OrderCreateDTO orderDTO, Optional<String> authUserId) {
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

        Order order = new Order();
        order.setDescription(orderDTO.description());
        order.setDestinationAddress(orderDTO.destinationAddress());
        order.setStatus(OrderStatus.PENDING);
        order.setBusiness(business);
        order.setRider(null);
        order.setAmount(orderDTO.amount());
        order.setCreationDate(LocalDateTime.now());
        order.setAssignedDate(null);
        order.setDeliveredDate(null);
        order.setNotes(orderDTO.notes() != null ? orderDTO.notes() : "");
        order.setClientPhone(orderDTO.clientPhone());
        order.setEstimatedReadyTime(orderDTO.estimatedReadyTime());
        order.setPaymentMethod(orderDTO.paymentMethod());

        return orderDao.create(order);
    }

    public List<Order> getPendingOrders(AuthUserIds.OrderAccessFilter filter) {
        List<Long> restrict = filter.restrictBusinessIds();
        if (restrict != null) {
            if (restrict.isEmpty()) {
                return List.of();
            }
            return orderDao.findAll(OrderStatus.PENDING, null, null, restrict, 0, 100);
        }
        return orderDao.findByStatus(OrderStatus.PENDING);
    }

    public Order getOrder(long id, Optional<String> authUserId) {
        Order order = orderDao.findById(id)
            .orElseThrow(NotFoundException::new);
        assertOrderOwnedByUser(order, authUserId);
        return order;
    }

    private void assertOrderOwnedByUser(Order order, Optional<String> authUserId) {
        if (authUserId.isEmpty()) {
            return;
        }
        String sub = authUserId.get();
        Business b = order.getBusiness();
        if (b == null || b.getAuthUserId() == null || !b.getAuthUserId().equals(sub)) {
            throw new NotFoundException();
        }
    }

    @Transactional
    public Order setStatus(long id, OrderStatus newStatus, Optional<String> authUserId) {
        Order order = getOrder(id, authUserId);
        OrderStatus current = order.getStatus();
        assertTransition(current, newStatus);

        if (newStatus == OrderStatus.ASSIGNED && current == OrderStatus.PENDING) {
            throw new IllegalArgumentException("Use POST /api/orders/{id}/assign/{riderId} para asignar");
        }

        if (newStatus == OrderStatus.DELIVERED) {
            if (order.getRider() == null) {
                throw new IllegalArgumentException("No hay rider asignado para marcar como entregado");
            }
        }

        order.setStatus(newStatus);
        LocalDateTime now = LocalDateTime.now();

        if (newStatus == OrderStatus.IN_TRAVEL && order.getPickedUpDate() == null) {
            order.setPickedUpDate(now);
        }
        if (newStatus == OrderStatus.CANCELLED && order.getCancelledDate() == null) {
            order.setCancelledDate(now);
        }
        if (newStatus == OrderStatus.DELIVERED && order.getDeliveredDate() == null) {
            order.setDeliveredDate(now);
            paymentService.applyCashCollectionOnDelivery(order, order.getRider());
        }

        return order;
    }

    private void assertTransition(OrderStatus from, OrderStatus to) {
        if (from == to) {
            return;
        }
        Set<OrderStatus> allowed = switch (from) {
            case PENDING -> EnumSet.of(OrderStatus.CANCELLED);
            case ASSIGNED -> EnumSet.of(OrderStatus.IN_TRAVEL, OrderStatus.CANCELLED);
            case IN_TRAVEL -> EnumSet.of(OrderStatus.DELIVERED);
            default -> EnumSet.noneOf(OrderStatus.class);
        };
        if (!allowed.contains(to)) {
            throw new IllegalArgumentException("Transición de estado no permitida: " + from + " -> " + to);
        }
    }

    @Transactional
    public Order assignRider(long orderId, long riderId, Optional<String> authUserId) {
        Order order = getOrder(orderId, authUserId);
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new IllegalArgumentException("Solo se pueden asignar riders a pedidos PENDING");
        }

        Rider rider = riderJpaDao.findById(riderId)
            .orElseThrow(() -> new NotFoundException("No se encontró un rider con ID: " + riderId));

        if (!Boolean.TRUE.equals(rider.getAvailable()) || !Boolean.TRUE.equals(rider.getActive())) {
            throw new IllegalArgumentException("El rider no está disponible o activo");
        }

        Business business = order.getBusiness();
        if (business.getPool() != null) {
            if (rider.getPool() == null || !rider.getPool().getId().equals(business.getPool().getId())) {
                throw new IllegalArgumentException("El rider debe pertenecer al mismo pool que el negocio");
            }
        }

        if (Boolean.TRUE.equals(rider.getCashSettlementBlocked())) {
            throw new IllegalArgumentException("El rider tiene liquidaciones pendientes y no puede recibir pedidos");
        }

        if (order.getPaymentMethod() != null && "CASH".equalsIgnoreCase(order.getPaymentMethod().trim())) {
            BigDecimal orderAmount = order.getAmount() != null ? order.getAmount() : BigDecimal.ZERO;
            BigDecimal current = rider.getCurrentCashAmount() != null ? rider.getCurrentCashAmount() : BigDecimal.ZERO;
            BigDecimal limit = rider.getCashLimit() != null ? rider.getCashLimit() : new BigDecimal("500000");
            if (current.add(orderAmount).compareTo(limit) > 0) {
                throw new IllegalArgumentException("El rider superaría el límite de efectivo con este pedido en efectivo");
            }
        }

        order.setRider(rider);
        order.setStatus(OrderStatus.ASSIGNED);
        order.setAssignedDate(LocalDateTime.now());

        return order;
    }
}
