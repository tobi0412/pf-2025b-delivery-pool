package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.planning.PlanningActiveLeg;
import ar.edu.itba.backend.planning.PlanningAgentSnapshot;
import ar.edu.itba.backend.planning.PlanningShipmentSnapshot;
import ar.edu.itba.backend.planning.RiderPlanningCoordinates;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import ar.edu.itba.backend.config.CashSettlementProperties;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Component
public class PoolPlanningContextBuilder {

    private final PlanningProperties props;
    private final ShiftsProperties shiftsProperties;
    private final CashSettlementProperties cashSettlementProperties;
    private final PlanningCoordinatesHydrationService coordinatesHydration;
    private final OrderJpaDao orderJpaDao;
    private final ShiftReservationJpaDao reservationJpaDao;

    public PoolPlanningContextBuilder(
        PlanningProperties props,
        ShiftsProperties shiftsProperties,
        CashSettlementProperties cashSettlementProperties,
        PlanningCoordinatesHydrationService coordinatesHydration,
        OrderJpaDao orderJpaDao,
        ShiftReservationJpaDao reservationJpaDao
    ) {
        this.props = props;
        this.shiftsProperties = shiftsProperties;
        this.cashSettlementProperties = cashSettlementProperties;
        this.coordinatesHydration = coordinatesHydration;
        this.orderJpaDao = orderJpaDao;
        this.reservationJpaDao = reservationJpaDao;
    }

    public record PlanningContext(
        List<PlanningAgentSnapshot> agents,
        List<PlanningShipmentSnapshot> shipments,
        Map<Long, List<PlanningActiveLeg>> activePlansByRiderId
    ) {}

    public PlanningContext build(List<Order> pendingOrders, List<Rider> riders) {
        hydrateBusinesses(pendingOrders);
        hydrateOrderDestinations(pendingOrders);

        java.util.Map<Long, java.time.LocalDateTime> slotEndByRider = java.util.Map.of();
        if (!riders.isEmpty()) {
            var riderPool = riders.getFirst().getPool();
            Long poolId = riderPool != null ? riderPool.getId() : null;
            if (poolId != null) {
                LocalDateTime now = PoolLocalClock.now(riderPool);
                slotEndByRider = new java.util.HashMap<>();
                for (var reservation : reservationJpaDao.findCheckedInActiveForPool(poolId, now)) {
                    var slot = reservation.getSlot();
                    slotEndByRider.put(
                        reservation.getRider().getId(),
                        LocalDateTime.of(reservation.getServiceDate(), slot.getEndTime())
                    );
                }
            }
        }

        List<PlanningAgentSnapshot> agents = new ArrayList<>();
        Map<Long, List<PlanningActiveLeg>> activePlans = new HashMap<>();

        for (Rider r : riders) {
            if (Boolean.TRUE.equals(r.getCashSettlementBlocked())) {
                continue;
            }
            Optional<double[]> gps = RiderPlanningCoordinates.resolvePlanningLatLon(
                r,
                props.getRiderLocationMaxStaleSeconds(),
                props.isTrustLegacyRiderCoordinatesWithoutTimestamp()
            );
            if (gps.isEmpty()) {
                continue;
            }
            List<Order> active = orderJpaDao.findActiveOrdersForRider(r.getId());
            Optional<double[]> start = RiderPlanningCoordinates.resolveEffectiveStartLatLon(
                r,
                active,
                props.getRiderLocationMaxStaleSeconds(),
                props.isTrustLegacyRiderCoordinatesWithoutTimestamp()
            );
            if (start.isEmpty()) {
                continue;
            }
            List<PlanningActiveLeg> legs = new ArrayList<>();
            for (Order o : active) {
                legs.add(toActiveLeg(o));
            }
            activePlans.put(r.getId(), legs);

            LocalDateTime lastAssign = null;
            for (Order o : active) {
                if (o.getAssignedDate() != null && (lastAssign == null || o.getAssignedDate().isAfter(lastAssign))) {
                    lastAssign = o.getAssignedDate();
                }
            }
            LocalDateTime lastDelivered = orderJpaDao.findLastDeliveredAtForRider(r.getId());
            int refillSinceDelivered = 0;
            if (lastDelivered != null) {
                refillSinceDelivered = orderJpaDao.countAssignmentsToRiderSince(r.getId(), lastDelivered);
            }

            agents.add(
                new PlanningAgentSnapshot(
                    r.getId(),
                    start.get()[0],
                    start.get()[1],
                    gps.get()[0],
                    gps.get()[1],
                    active.size(),
                    RiderPlanningCoordinates.isFreshForRefill(
                        r,
                        props.getRiderLocationMaxStaleSeconds(),
                        props.isTrustLegacyRiderCoordinatesWithoutTimestamp()
                    ),
                    lastAssign,
                    lastDelivered,
                    refillSinceDelivered,
                    slotEndByRider.get(r.getId()),
                    r.getCurrentCashAmount(),
                    r.getCashLimit(),
                    resolveSettlementDueBusinessId(r)
                )
            );
        }

        List<PlanningShipmentSnapshot> shipments = new ArrayList<>();
        for (Order o : pendingOrders) {
            PlanningShipmentSnapshot snap = toShipment(o);
            if (snap != null) {
                shipments.add(snap);
            }
        }

        return new PlanningContext(agents, shipments, activePlans);
    }

    private void hydrateBusinesses(List<Order> pendingOrders) {
        Map<Long, Business> seen = new HashMap<>();
        for (Order o : pendingOrders) {
            Business b = o.getBusiness();
            if (b != null) {
                seen.putIfAbsent(b.getId(), b);
            }
        }
        for (Business b : seen.values()) {
            coordinatesHydration.hydrateBusinessPickupIfNeeded(b);
        }
    }

    private void hydrateOrderDestinations(List<Order> pendingOrders) {
        for (Order o : pendingOrders) {
            coordinatesHydration.hydrateOrderDestinationIfNeeded(o);
        }
    }

    private PlanningShipmentSnapshot toShipment(Order o) {
        Business b = o.getBusiness();
        if (b == null || b.getLatitude() == null || b.getLongitude() == null) {
            return null;
        }
        return new PlanningShipmentSnapshot(
            o.getId(),
            b.getId(),
            b.getLatitude(),
            b.getLongitude(),
            o.getCreationDate(),
            o.getEstimatedReadyTime(),
            o.getDestinationLatitude(),
            o.getDestinationLongitude(),
            o.getAmount(),
            o.getPaymentMethod()
        );
    }

    private static PlanningActiveLeg toActiveLeg(Order o) {
        Business b = o.getBusiness();
        double pickupLat = b != null && b.getLatitude() != null ? b.getLatitude() : 0;
        double pickupLon = b != null && b.getLongitude() != null ? b.getLongitude() : 0;
        boolean pickupPending = o.getStatus() == OrderStatus.ASSIGNED;
        boolean inTravel = o.getStatus() == OrderStatus.IN_TRAVEL;
        long businessId = b != null ? b.getId() : 0L;
        return new PlanningActiveLeg(
            pickupPending,
            inTravel,
            pickupLat,
            pickupLon,
            o.getDestinationLatitude(),
            o.getDestinationLongitude(),
            o.getAssignedDate(),
            businessId
        );
    }

    private Long resolveSettlementDueBusinessId(Rider rider) {
        if (!cashSettlementProperties.isGraceEnabled()) {
            return null;
        }
        if (rider.getSettlementDueBusinessId() == null || rider.getSettlementDueDeadlineAt() == null) {
            return null;
        }
        if (!RiderCashBalanceHelper.isSettlementRequired(rider)) {
            return null;
        }
        return rider.getSettlementDueBusinessId();
    }
}
