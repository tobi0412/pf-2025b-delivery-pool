package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.planning.PickupDeliveryOptimizer;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningProposal;
import ar.edu.itba.backend.planning.PlanningResult;
import ar.edu.itba.backend.planning.PlanningRunStats;
import ar.edu.itba.backend.planning.TravelCostsEstimator;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class PoolAutoAssignmentService {

    private static final Logger log = LoggerFactory.getLogger(PoolAutoAssignmentService.class);

    private final PlanningProperties props;
    private final ShiftsProperties shiftsProperties;
    private final OrderJpaDao orderDao;
    private final RiderJpaDao riderDao;
    private final OrderService orderService;
    private final TravelCostsEstimator travelCostsEstimator;
    private final PickupDeliveryOptimizer optimizer;
    private final PoolPlanningContextBuilder contextBuilder;
    private final PoolAssignmentLock poolAssignmentLock;
    private final PlanningMetricsService planningMetricsService;
    private final RiderAssignmentEligibilityService riderEligibilityService;

    public PoolAutoAssignmentService(
        PlanningProperties props,
        ShiftsProperties shiftsProperties,
        OrderJpaDao orderDao,
        RiderJpaDao riderDao,
        OrderService orderService,
        TravelCostsEstimator travelCostsEstimator,
        PickupDeliveryOptimizer optimizer,
        PoolPlanningContextBuilder contextBuilder,
        PoolAssignmentLock poolAssignmentLock,
        PlanningMetricsService planningMetricsService,
        RiderAssignmentEligibilityService riderEligibilityService
    ) {
        this.props = props;
        this.shiftsProperties = shiftsProperties;
        this.orderDao = orderDao;
        this.riderDao = riderDao;
        this.orderService = orderService;
        this.travelCostsEstimator = travelCostsEstimator;
        this.optimizer = optimizer;
        this.contextBuilder = contextBuilder;
        this.poolAssignmentLock = poolAssignmentLock;
        this.planningMetricsService = planningMetricsService;
        this.riderEligibilityService = riderEligibilityService;
    }

    /**
     * Una corrida de auto-asignación para un pool (eventos + scheduler de respaldo).
     */
    @Transactional
    public void assignForPool(long poolId) {
        if (!props.isAutoAssignEnabled()) {
            return;
        }
        poolAssignmentLock.runExclusive(poolId, () -> {
            int fetchLimit = resolveReadyFetchLimit(poolId);
            List<Order> pendingOrders = orderDao.findReadyByPoolId(poolId, fetchLimit);
            if (pendingOrders.isEmpty()) {
                return;
            }

            List<Rider> riders = riderEligibilityService.findEligibleForAssignment(poolId, LocalDateTime.now());
            PoolPlanningContextBuilder.PlanningContext ctx = contextBuilder.build(pendingOrders, riders);
            if (ctx.agents().isEmpty() || ctx.shipments().isEmpty()) {
                log.debug("planning_skip pool={} agents={} shipments={}", poolId, ctx.agents().size(), ctx.shipments().size());
                return;
            }

            PlanningOptimizationInput input = new PlanningOptimizationInput(
                ctx.agents(),
                ctx.shipments(),
                props.getPlannerBatchMax(),
                props.getPlannerMaxRoutingCalls(),
                props.getMaxActiveOrdersPerRider(),
                props.getLoadPenaltyMeters(),
                props.getFairnessReservedSlots(),
                true,
                ctx.activePlansByRiderId(),
                LocalDateTime.now(),
                props.toPoliciesSnapshot(shiftsProperties.getEndSlackMinutes()),
                poolId
            );

            PlanningResult result = optimizer.optimize(input, travelCostsEstimator);
            PlanningRunStats stats = planningMetricsService.enrichWithWaitStats(
                ctx.shipments(),
                input.optimizationClock(),
                result.stats()
            );
            planningMetricsService.logRun(poolId, stats, pendingOrders.size());

            for (PlanningProposal p : result.proposals()) {
                try {
                    orderService.assignRider(p.orderId(), p.riderId(), null);
                    log.info("planning_assigned pool={} order={} rider={}", poolId, p.orderId(), p.riderId());
                } catch (Exception ex) {
                    log.debug(
                        "planning_assign_skipped pool={} order={} rider={} reason={}",
                        poolId,
                        p.orderId(),
                        p.riderId(),
                        ex.getMessage()
                    );
                }
            }
        });
    }

    public List<Long> poolIdsWithReadyOrders() {
        return orderDao.findDistinctPoolIdsWithReadyOrders();
    }

    /**
     * Prefetch base + burst si la cola READY supera el tope: más candidatos entran al ranker sin traer todo el pool.
     */
    int resolveReadyFetchLimit(long poolId) {
        int base = props.getPlannerBatchMax()
            + props.getFairnessReservedSlots()
            + props.getPlannerPrefetchExtra();
        long readyCount = orderDao.countReadyByPoolId(poolId);
        if (readyCount <= base) {
            return base;
        }
        long extra = Math.min(readyCount - base, props.getPlannerPrefetchBurstMax());
        return (int) Math.min(readyCount, base + extra);
    }
}
