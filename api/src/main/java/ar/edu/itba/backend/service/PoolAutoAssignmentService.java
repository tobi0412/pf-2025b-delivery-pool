package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.planning.PickupDeliveryOptimizer;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningPoolContext;
import ar.edu.itba.backend.planning.PlanningPrefetchSelector;
import ar.edu.itba.backend.planning.PlanningProposal;
import ar.edu.itba.backend.planning.PlanningResult;
import ar.edu.itba.backend.planning.PlanningRunReport;
import ar.edu.itba.backend.planning.PlanningRunStats;
import ar.edu.itba.backend.planning.TravelCostsEstimator;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
    private final PlanningPrefetchSelector prefetchSelector;
    private final PlanningPoolContextFactory poolContextFactory;
    private final PoolService poolService;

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
        RiderAssignmentEligibilityService riderEligibilityService,
        PlanningPrefetchSelector prefetchSelector,
        PlanningPoolContextFactory poolContextFactory,
        PoolService poolService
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
        this.prefetchSelector = prefetchSelector;
        this.poolContextFactory = poolContextFactory;
        this.poolService = poolService;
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
            long readyTotal = orderDao.countReadyByPoolId(poolId);
            if (readyTotal == 0) {
                return;
            }
            int fetchLimit = resolveReadyFetchLimit(poolId, readyTotal);
            Pool pool = poolService.getPool(poolId);
            LocalDateTime now = PoolLocalClock.now(pool);
            List<Order> pendingOrders = prefetchSelector.selectReadyOrders(poolId, fetchLimit, now);
            if (pendingOrders.isEmpty()) {
                return;
            }

            List<Rider> riders = riderEligibilityService.findEligibleForAssignment(poolId, now);
            PoolPlanningContextBuilder.PlanningContext ctx = contextBuilder.build(pendingOrders, riders);
            if (ctx.agents().isEmpty() || ctx.shipments().isEmpty()) {
                log.info(
                    "planning_skip pool={} ready={} agents={} shipments={} eligible_riders={}",
                    poolId,
                    readyTotal,
                    ctx.agents().size(),
                    ctx.shipments().size(),
                    riders.size()
                );
                return;
            }

            PlanningPoolContext poolContext = poolContextFactory.forPool(poolId);
            int batchMax = effectiveBatchMax();

            PlanningOptimizationInput input = new PlanningOptimizationInput(
                ctx.agents(),
                ctx.shipments(),
                batchMax,
                props.getPlannerMaxRoutingCalls(),
                props.getMaxActiveOrdersPerRider(),
                props.getLoadPenaltyMeters(),
                props.getFairnessReservedSlots(),
                true,
                ctx.activePlansByRiderId(),
                now,
                props.toPoliciesSnapshot(shiftsProperties.getEndSlackMinutes()),
                poolId,
                poolContext
            );

            planningMetricsService.beginMatrixTracking();
            PlanningResult result = optimizer.optimize(input, travelCostsEstimator);
            PlanningRunStats stats = planningMetricsService.enrichWithWaitStats(
                ctx.shipments(),
                input.optimizationClock(),
                result.stats()
            );

            Map<String, Integer> assignFailures = new HashMap<>();
            int persisted = 0;
            for (PlanningProposal p : result.proposals()) {
                try {
                    orderService.assignRider(p.orderId(), p.riderId(), null);
                    persisted++;
                    log.info("planning_assigned pool={} order={} rider={}", poolId, p.orderId(), p.riderId());
                } catch (Exception ex) {
                    String reason = classifyAssignFailure(ex.getMessage());
                    assignFailures.merge(reason, 1, Integer::sum);
                    log.debug(
                        "planning_assign_skipped pool={} order={} rider={} reason={}",
                        poolId,
                        p.orderId(),
                        p.riderId(),
                        ex.getMessage()
                    );
                }
            }

            PlanningRunReport report = new PlanningRunReport(
                poolId,
                now,
                stats.optimizerUsed(),
                readyTotal,
                fetchLimit,
                pendingOrders.size(),
                stats.batchSize(),
                stats.proposalsBeforeValidation(),
                stats.proposalsAfterValidation(),
                persisted,
                stats.proposalsAfterValidation() - persisted,
                stats.externalPlannerCalled(),
                stats.fellBackToLocalGreedy(),
                stats.routingCallsUsed(),
                stats.pendingWaitP50Minutes(),
                stats.pendingWaitP95Minutes(),
                result.primaryClusterCell(),
                Map.copyOf(assignFailures),
                planningMetricsService.drainMatrixReasons()
            );
            planningMetricsService.recordRun(report);
        });
    }

    @Transactional(readOnly = true)
    public List<Long> poolIdsWithReadyOrders() {
        return orderDao.findDistinctPoolIdsWithReadyOrders();
    }

    int resolveReadyFetchLimit(long poolId, long readyCount) {
        int base = props.getPlannerBatchMax()
            + props.getFairnessReservedSlots()
            + props.getPlannerPrefetchExtra();
        if (readyCount <= base) {
            return base;
        }
        long extra = Math.min(readyCount - base, props.getPlannerPrefetchBurstMax());
        return (int) Math.min(readyCount, base + extra);
    }

    private int effectiveBatchMax() {
        String provider = props.getPlanningOptimizerProvider();
        if (provider != null && provider.equalsIgnoreCase("geoapify")) {
            return Math.min(props.getPlannerBatchMax(), props.getPlannerBatchMaxGeoapify());
        }
        return props.getPlannerBatchMax();
    }

    private static String classifyAssignFailure(String message) {
        if (message == null) {
            return "unknown";
        }
        String m = message.toLowerCase();
        if (m.contains("efectivo") || m.contains("cash")) {
            return "cash_limit";
        }
        if (m.contains("radio operativo")) {
            return "operation_radius";
        }
        if (m.contains("geocerca") || m.contains("radio operativo del pool") || m.contains("fuera del")) {
            return "geofence";
        }
        if (m.contains("turno") || m.contains("shift")) {
            return "shift";
        }
        return "other";
    }
}
