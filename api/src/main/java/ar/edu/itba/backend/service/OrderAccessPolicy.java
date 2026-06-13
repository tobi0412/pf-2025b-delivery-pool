package ar.edu.itba.backend.service;

import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;

@Component
public class OrderAccessPolicy {

    private final RiderJpaDao riderJpaDao;
    private final PoolAuthorization poolAuthorization;

    public OrderAccessPolicy(RiderJpaDao riderJpaDao, PoolAuthorization poolAuthorization) {
        this.riderJpaDao = riderJpaDao;
        this.poolAuthorization = poolAuthorization;
    }

    public void assertCanReadOrder(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (orderPoolId(order).map(poolId -> poolAuthorization.isPoolAdmin(authentication, poolId)).orElse(false)) {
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

    public void assertBusinessCanMarkReady(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (orderPoolId(order).map(poolId -> poolAuthorization.isPoolAdmin(authentication, poolId)).orElse(false)) {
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

    public void assertRoleAllowsStatusChange(Order order, OrderStatus to, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (orderPoolId(order).map(poolId -> poolAuthorization.isPoolAdmin(authentication, poolId)).orElse(false)) {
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

    public void assertTransition(OrderStatus from, OrderStatus to) {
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

    private static boolean samePool(Rider rider, Order order) {
        if (rider.getPool() == null || order.getBusiness() == null || order.getBusiness().getPool() == null) {
            return false;
        }
        return rider.getPool().getId().equals(order.getBusiness().getPool().getId());
    }

    private static Optional<Long> orderPoolId(Order order) {
        if (order == null || order.getBusiness() == null || order.getBusiness().getPool() == null) {
            return Optional.empty();
        }
        return Optional.of(order.getBusiness().getPool().getId());
    }
}
