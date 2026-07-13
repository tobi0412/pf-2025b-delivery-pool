package ar.edu.itba.backend.planning.sim;

import ar.edu.itba.backend.planning.PlanningAgentSnapshot;
import ar.edu.itba.backend.planning.PlanningNominalSpeed;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningPoliciesSnapshot;
import ar.edu.itba.backend.planning.PlanningProposal;
import ar.edu.itba.backend.planning.PlanningShipmentSnapshot;
import ar.edu.itba.backend.planning.TravelCostsEstimator;
import ar.edu.itba.backend.util.GeoUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;

/**
 * Simulador de franja operativa: llegada de pedidos, re-planificación periódica, movimiento de riders.
 */
public final class PlanningDaySimulator {

    private static final double HOURLY_RATE_ARS = 8000.0;
    private static final double KM_PER_DEG_LAT = 111.0;

    private final SimOptimizerFactory optimizers = new SimOptimizerFactory();
    private final TravelCostsEstimator estimator = SimPlanningFixtures.haversineEstimator();
    private final PlanningPoliciesSnapshot policies = SimPlanningFixtures.defaultPolicies();

    public PlanningDaySimulatorResult run(PlanningDaySimulatorConfig config) {
        Random rng = new Random(config.seed());
        List<SimBusiness> businesses = generateBusinesses(config, rng);
        List<SimRider> riders = generateRiders(config, businesses);
        List<SimOrder> orders = generateOrders(config, businesses, rng);

        double totalKm = 0;
        long idleRiderTicks = 0;
        int ticks = config.windowMinutes() / config.tickMinutes();

        for (int tick = 0; tick < ticks; tick++) {
            LocalDateTime now = config.windowStart().plusMinutes((long) tick * config.tickMinutes());

            for (SimOrder o : orders) {
                if (o.status == SimOrderStatus.WAITING_PREP && !now.isBefore(o.readyAt)) {
                    o.status = SimOrderStatus.READY;
                }
            }

            if (tick % config.replanMinutes() == 0) {
                applyAssignments(config, riders, orders, now);
            }

            for (SimRider rider : riders) {
                if (rider.leg == null) {
                    startNextQueuedLeg(rider, orders, now);
                }
                if (rider.leg == null) {
                    idleRiderTicks++;
                } else {
                    double meters = metersPerTick(now, config.tickMinutes());
                    totalKm += advanceRider(rider, orders, now, meters);
                }
            }
        }

        return aggregate(config, orders, riders, totalKm, idleRiderTicks, ticks);
    }

    private void applyAssignments(
        PlanningDaySimulatorConfig config,
        List<SimRider> riders,
        List<SimOrder> orders,
        LocalDateTime now
    ) {
        List<SimOrder> ready = orders.stream()
            .filter(o -> o.status == SimOrderStatus.READY)
            .sorted(Comparator.comparing(o -> o.readyAt))
            .toList();
        if (ready.isEmpty()) {
            return;
        }

        if (config.fleetModel() == SimFleetModel.POOL) {
            assignPool(config, riders, ready, orders, now);
        } else {
            Map<Long, List<SimOrder>> byBusiness = ready.stream()
                .collect(Collectors.groupingBy(o -> o.businessId));
            for (SimRider rider : riders) {
                List<SimOrder> subset = byBusiness.getOrDefault(rider.dedicatedBusinessId, List.of());
                if (!subset.isEmpty()) {
                    assignSubset(config, List.of(rider), subset, orders, now);
                }
            }
        }
    }

    private void assignPool(
        PlanningDaySimulatorConfig config,
        List<SimRider> riders,
        List<SimOrder> ready,
        List<SimOrder> allOrders,
        LocalDateTime now
    ) {
        assignSubset(config, riders, ready, allOrders, now);
    }

    private void assignSubset(
        PlanningDaySimulatorConfig config,
        List<SimRider> riders,
        List<SimOrder> ready,
        List<SimOrder> allOrders,
        LocalDateTime now
    ) {
        List<PlanningAgentSnapshot> agents = riders.stream()
            .map(r -> toAgent(r, now))
            .toList();
        List<PlanningShipmentSnapshot> shipments = ready.stream()
            .map(this::toShipment)
            .toList();
        if (agents.isEmpty() || shipments.isEmpty()) {
            return;
        }

        PlanningOptimizationInput input = new PlanningOptimizationInput(
            agents,
            shipments,
            config.maxBatchSize(),
            10_000,
            config.maxActiveOrdersPerRider(),
            2000,
            3,
            false,
            Map.of(),
            now,
            policies,
            1L,
            null
        );

        var result = optimizers.optimize(config.algorithm(), input, estimator);
        Map<Long, SimOrder> byId = new HashMap<>();
        for (SimOrder o : allOrders) {
            byId.put(o.id, o);
        }

        for (PlanningProposal p : result.proposals()) {
            SimOrder order = byId.get(p.orderId());
            SimRider rider = riders.stream().filter(r -> r.id == p.riderId()).findFirst().orElse(null);
            if (order == null || rider == null || order.status != SimOrderStatus.READY) {
                continue;
            }
            order.status = SimOrderStatus.ASSIGNED;
            order.assignedAt = now;
            order.assignedRiderId = rider.id;
            rider.assignedQueue.addLast(order.id);
            rider.activeOrderCount++;
        }
    }

    private void startNextQueuedLeg(SimRider rider, List<SimOrder> orders, LocalDateTime now) {
        if (rider.assignedQueue.isEmpty()) {
            return;
        }
        long orderId = rider.assignedQueue.peekFirst();
        SimOrder order = orders.stream().filter(o -> o.id == orderId).findFirst().orElse(null);
        if (order == null) {
            rider.assignedQueue.pollFirst();
            return;
        }
        if (order.status != SimOrderStatus.ASSIGNED && order.status != SimOrderStatus.IN_PROGRESS) {
            rider.assignedQueue.pollFirst();
            return;
        }
        order.status = SimOrderStatus.IN_PROGRESS;
        rider.leg = SimLeg.toPickup(order, rider.lat, rider.lon);
    }

    private double advanceRider(SimRider rider, List<SimOrder> orders, LocalDateTime now, double maxMeters) {
        SimLeg leg = rider.leg;
        if (leg == null) {
            return 0;
        }

        double step = Math.min(maxMeters, leg.remainingMeters);
        double progressAfter = 1.0 - ((leg.remainingMeters - step) / Math.max(leg.totalMeters, 1e-6));
        rider.lat = leg.startLat + (leg.targetLat - leg.startLat) * progressAfter;
        rider.lon = leg.startLon + (leg.targetLon - leg.startLon) * progressAfter;
        leg.remainingMeters -= step;

        if (leg.remainingMeters > 1.0) {
            return step / 1000.0;
        }

        rider.lat = leg.targetLat;
        rider.lon = leg.targetLon;

        SimOrder order = orders.stream().filter(o -> o.id == leg.orderId).findFirst().orElse(null);
        if (order == null) {
            rider.leg = null;
            return step / 1000.0;
        }

        if (leg.phase == SimLegPhase.TO_PICKUP) {
            rider.leg = SimLeg.toDelivery(order, rider.lat, rider.lon);
            return step / 1000.0;
        }

        order.status = SimOrderStatus.DELIVERED;
        order.deliveredAt = now;
        rider.leg = null;
        rider.activeOrderCount = Math.max(0, rider.activeOrderCount - 1);
        rider.assignedQueue.pollFirst();
        return step / 1000.0;
    }

    private double metersPerTick(LocalDateTime now, int tickMinutes) {
        double mps = PlanningNominalSpeed.metersPerSecond(now, policies);
        return mps * tickMinutes * 60L;
    }

    private PlanningDaySimulatorResult aggregate(
        PlanningDaySimulatorConfig config,
        List<SimOrder> orders,
        List<SimRider> riders,
        double totalKm,
        long idleRiderTicks,
        int ticks
    ) {
        List<SimOrder> delivered = orders.stream()
            .filter(o -> o.status == SimOrderStatus.DELIVERED)
            .toList();
        List<SimOrder> dropped = orders.stream()
            .filter(o -> o.status == SimOrderStatus.READY || o.status == SimOrderStatus.ASSIGNED
                || o.status == SimOrderStatus.IN_PROGRESS)
            .toList();

        double avgDelivery = delivered.stream()
            .mapToDouble(o -> minutesBetween(o.createdAt, o.deliveredAt))
            .average()
            .orElse(0);

        double avgWait = delivered.stream()
            .filter(o -> o.assignedAt != null)
            .mapToDouble(o -> minutesBetween(o.readyAt, o.assignedAt))
            .average()
            .orElse(0);

        long riderTicks = (long) riders.size() * ticks;
        double idleFraction = riderTicks > 0 ? (double) idleRiderTicks / riderTicks : 0;
        double avgRiderIdleMinutes = idleFraction * config.windowMinutes();

        double windowHours = config.windowMinutes() / 60.0;
        double fleetCost = config.riderCount() * HOURLY_RATE_ARS * windowHours;

        return new PlanningDaySimulatorResult(
            totalKm,
            avgDelivery,
            avgWait,
            idleFraction,
            avgRiderIdleMinutes,
            delivered.size(),
            dropped.size(),
            orders.size(),
            fleetCost,
            config.businessCount(),
            config.riderCount(),
            config.fleetModel(),
            config.algorithm(),
            config.seed()
        );
    }

    private static double minutesBetween(LocalDateTime from, LocalDateTime to) {
        if (from == null || to == null) {
            return 0;
        }
        return java.time.Duration.between(from, to).toMillis() / 60_000.0;
    }

    private List<SimBusiness> generateBusinesses(PlanningDaySimulatorConfig config, Random rng) {
        List<SimBusiness> list = new ArrayList<>();
        for (int b = 1; b <= config.businessCount(); b++) {
            double angle = rng.nextDouble() * 2 * Math.PI;
            double distKm = rng.nextDouble() * config.businessSpreadKm();
            double dLat = (distKm / KM_PER_DEG_LAT) * Math.cos(angle);
            double dLon = (distKm / (KM_PER_DEG_LAT * Math.cos(Math.toRadians(config.centerLat())))) * Math.sin(angle);
            list.add(new SimBusiness(b, config.centerLat() + dLat, config.centerLon() + dLon));
        }
        return list;
    }

    private List<SimRider> generateRiders(PlanningDaySimulatorConfig config, List<SimBusiness> businesses) {
        List<SimRider> list = new ArrayList<>();
        if (config.fleetModel() == SimFleetModel.DEDICATED) {
            for (SimBusiness b : businesses) {
                list.add(new SimRider(b.id, b.id, b.lat, b.lon));
            }
            return list;
        }
        for (int r = 1; r <= config.poolRiderCount(); r++) {
            SimBusiness anchor = businesses.get((r - 1) % businesses.size());
            list.add(new SimRider(r, -1, anchor.lat, anchor.lon));
        }
        return list;
    }

    private List<SimOrder> generateOrders(PlanningDaySimulatorConfig config, List<SimBusiness> businesses, Random rng) {
        List<SimOrder> orders = new ArrayList<>();
        long nextId = 1;
        int hours = Math.max(1, config.windowMinutes() / 60);
        for (int h = 0; h < hours; h++) {
            for (SimBusiness b : businesses) {
                int count = poisson(config.ordersPerHourPerBusiness(), rng);
                for (int i = 0; i < count; i++) {
                    int minuteInHour = rng.nextInt(60);
                    LocalDateTime created = config.windowStart().plusHours(h).plusMinutes(minuteInHour);
                    if (created.isAfter(config.windowStart().plusMinutes(config.windowMinutes()))) {
                        continue;
                    }
                    double angle = rng.nextDouble() * 2 * Math.PI;
                    double distKm = 0.3 + rng.nextDouble() * config.deliveryRadiusKm();
                    double dLat = (distKm / KM_PER_DEG_LAT) * Math.cos(angle);
                    double dLon = (distKm / (KM_PER_DEG_LAT * Math.cos(Math.toRadians(b.lat)))) * Math.sin(angle);
                    orders.add(new SimOrder(
                        nextId++,
                        b.id,
                        created,
                        created.plusMinutes(config.prepMinutes()),
                        b.lat,
                        b.lon,
                        b.lat + dLat,
                        b.lon + dLon
                    ));
                }
            }
        }
        orders.sort(Comparator.comparing(o -> o.createdAt));
        return orders;
    }

    private static int poisson(double lambda, Random rng) {
        double L = Math.exp(-lambda);
        int k = 0;
        double p = 1.0;
        do {
            k++;
            p *= rng.nextDouble();
        } while (p > L);
        return k - 1;
    }

    private PlanningAgentSnapshot toAgent(SimRider r, LocalDateTime now) {
        return new PlanningAgentSnapshot(
            r.id,
            r.lat,
            r.lon,
            r.lat,
            r.lon,
            r.activeOrderCount,
            true,
            r.activeOrderCount > 0 ? now.minusMinutes(5) : null,
            now.minusHours(1),
            r.activeOrderCount,
            null,
            BigDecimal.ZERO,
            new BigDecimal("500000"),
            null
        );
    }

    private PlanningShipmentSnapshot toShipment(SimOrder o) {
        return new PlanningShipmentSnapshot(
            o.id,
            o.businessId,
            o.pickupLat,
            o.pickupLon,
            o.createdAt,
            o.readyAt,
            o.destLat,
            o.destLon,
            BigDecimal.valueOf(1500),
            "CARD"
        );
    }

    private enum SimOrderStatus {
        WAITING_PREP, READY, ASSIGNED, IN_PROGRESS, DELIVERED
    }

    private enum SimLegPhase {
        TO_PICKUP, TO_DELIVERY
    }

    private record SimBusiness(long id, double lat, double lon) {}

    private static final class SimRider {
        final long id;
        final long dedicatedBusinessId;
        double lat;
        double lon;
        int activeOrderCount;
        SimLeg leg;
        final Deque<Long> assignedQueue = new ArrayDeque<>();

        SimRider(long id, long dedicatedBusinessId, double lat, double lon) {
            this.id = id;
            this.dedicatedBusinessId = dedicatedBusinessId;
            this.lat = lat;
            this.lon = lon;
        }
    }

    private static final class SimOrder {
        final long id;
        final long businessId;
        final LocalDateTime createdAt;
        final LocalDateTime readyAt;
        final double pickupLat;
        final double pickupLon;
        final double destLat;
        final double destLon;
        SimOrderStatus status = SimOrderStatus.WAITING_PREP;
        LocalDateTime assignedAt;
        LocalDateTime deliveredAt;
        long assignedRiderId;

        SimOrder(
            long id,
            long businessId,
            LocalDateTime createdAt,
            LocalDateTime readyAt,
            double pickupLat,
            double pickupLon,
            double destLat,
            double destLon
        ) {
            this.id = id;
            this.businessId = businessId;
            this.createdAt = createdAt;
            this.readyAt = readyAt;
            this.pickupLat = pickupLat;
            this.pickupLon = pickupLon;
            this.destLat = destLat;
            this.destLon = destLon;
        }
    }

    private static final class SimLeg {
        final SimLegPhase phase;
        final long orderId;
        final double startLat;
        final double startLon;
        final double targetLat;
        final double targetLon;
        final double totalMeters;
        double remainingMeters;

        SimLeg(SimLegPhase phase, long orderId, double fromLat, double fromLon, double toLat, double toLon) {
            this.phase = phase;
            this.orderId = orderId;
            this.startLat = fromLat;
            this.startLon = fromLon;
            this.targetLat = toLat;
            this.targetLon = toLon;
            this.totalMeters = GeoUtils.distanceMeters(fromLat, fromLon, toLat, toLon);
            this.remainingMeters = this.totalMeters;
        }

        static SimLeg toPickup(SimOrder o, double fromLat, double fromLon) {
            return new SimLeg(SimLegPhase.TO_PICKUP, o.id, fromLat, fromLon, o.pickupLat, o.pickupLon);
        }

        static SimLeg toDelivery(SimOrder o, double fromLat, double fromLon) {
            return new SimLeg(SimLegPhase.TO_DELIVERY, o.id, fromLat, fromLon, o.destLat, o.destLon);
        }
    }
}
