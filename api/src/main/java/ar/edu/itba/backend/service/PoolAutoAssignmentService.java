package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.planning.ConfigurablePickupDeliveryOptimizer;
import ar.edu.itba.backend.planning.PlanningEffectiveConfig;
import ar.edu.itba.backend.planning.PlanningBenchTraceCollector;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningPoolContext;
import ar.edu.itba.backend.planning.PlanningPrefetchSelector;
import ar.edu.itba.backend.planning.PlanningProposal;
import ar.edu.itba.backend.planning.PlanningResult;
import ar.edu.itba.backend.planning.PlanningRunOptions;
import ar.edu.itba.backend.planning.PlanningRunReport;
import ar.edu.itba.backend.planning.PlanningRunStats;
import ar.edu.itba.backend.planning.PlanningShipmentSnapshot;
import ar.edu.itba.backend.planning.TravelCostsEstimator;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;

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
    private final OrderService orderService;
    private final TravelCostsEstimator travelCostsEstimator;
    private final ConfigurablePickupDeliveryOptimizer optimizer;
    private final PoolPlanningContextBuilder contextBuilder;
    private final PoolAssignmentLock poolAssignmentLock;
    private final PlanningMetricsService planningMetricsService;
    private final RiderAssignmentEligibilityService riderEligibilityService;
    private final PlanningPrefetchSelector prefetchSelector;
    private final PlanningPoolContextFactory poolContextFactory;
    private final PlanningBenchTraceCollector benchTraceCollector;

    public PoolAutoAssignmentService(
        PlanningProperties props,
        ShiftsProperties shiftsProperties,
        OrderJpaDao orderDao,
        OrderService orderService,
        TravelCostsEstimator travelCostsEstimator,
        ConfigurablePickupDeliveryOptimizer optimizer,
        PoolPlanningContextBuilder contextBuilder,
        PoolAssignmentLock poolAssignmentLock,
        PlanningMetricsService planningMetricsService,
        RiderAssignmentEligibilityService riderEligibilityService,
        PlanningPrefetchSelector prefetchSelector,
        PlanningPoolContextFactory poolContextFactory,
        PlanningBenchTraceCollector benchTraceCollector
    ) {
        this.props = props;
        this.shiftsProperties = shiftsProperties;
        this.orderDao = orderDao;
        this.orderService = orderService;
        this.travelCostsEstimator = travelCostsEstimator;
        this.optimizer = optimizer;
        this.contextBuilder = contextBuilder;
        this.poolAssignmentLock = poolAssignmentLock;
        this.planningMetricsService = planningMetricsService;
        this.riderEligibilityService = riderEligibilityService;
        this.prefetchSelector = prefetchSelector;
        this.poolContextFactory = poolContextFactory;
        this.benchTraceCollector = benchTraceCollector;
    }

    /**
     * Una corrida de auto-asignación para un pool (eventos + scheduler de respaldo).
     */
    @Transactional
    public void assignForPool(long poolId) {
        assignForPool(poolId, false, PlanningRunOptions.empty());
    }

    /**
     * @param forceManualRun {@code true} para {@code POST /pools/{id}/planning/run} aunque
     *        {@code auto-assign-enabled=false} (demo Streamlit sin asignación al crear pedidos).
     */
    @Transactional
    public void assignForPool(long poolId, boolean forceManualRun) {
        assignForPool(poolId, forceManualRun, PlanningRunOptions.empty());
    }

    /**
     * @param optimizerOverride proveedor puntual ({@code local}, {@code fifo}, …); null = config por defecto.
     */
    @Transactional
    public void assignForPool(long poolId, boolean forceManualRun, String optimizerOverride) {
        assignForPool(poolId, forceManualRun, PlanningRunOptions.ofOptimizer(optimizerOverride));
    }

    /**
     * Corrida con opciones de bench (overrides, run_id, optimizer).
     */
    @Transactional
    public void assignForPool(long poolId, boolean forceManualRun, PlanningRunOptions options) {
        PlanningRunOptions opts = options != null ? options : PlanningRunOptions.empty();
        if (!forceManualRun && !props.isAutoAssignEnabled()) {
            return;
        }
        poolAssignmentLock.runExclusive(poolId, () -> {
            benchTraceCollector.begin(poolId, opts.runId());
            try {
                runAssignment(poolId, opts);
            } finally {
                benchTraceCollector.finish().ifPresent(trace ->
                    planningMetricsService.recordBenchTrace(poolId, trace)
                );
            }
        });
    }

    private void runAssignment(long poolId, PlanningRunOptions opts) {
        long readyTotal = orderDao.countReadyByPoolId(poolId);
        if (readyTotal == 0) {
            return;
        }

        Map<String, Object> overrides = opts.policyOverrides() != null ? opts.policyOverrides() : Map.of();
        PlanningEffectiveConfig effective = PlanningEffectiveConfig.from(
            props,
            shiftsProperties.getEndSlackMinutes(),
            overrides
        );

        int fetchLimit = effective.resolveReadyFetchLimit(readyTotal);
        LocalDateTime now = opts.simulationNow() != null ? opts.simulationNow() : LocalDateTime.now();
        List<Order> pendingOrders = prefetchSelector.selectReadyOrders(poolId, fetchLimit, now);
        if (pendingOrders.isEmpty()) {
            return;
        }

        benchTraceCollector.recordPrefetch(pendingOrders.stream().map(Order::getId).toList());

        List<Rider> riders = riderEligibilityService.findEligibleForAssignment(poolId, now);
        PoolPlanningContextBuilder.PlanningContext ctx = contextBuilder.build(pendingOrders, riders);
        if (ctx.agents().isEmpty() || ctx.shipments().isEmpty()) {
            log.info(
                "planning_skip pool={} ready={} agents={} shipments={} eligible_riders={} run_id={}",
                poolId,
                readyTotal,
                ctx.agents().size(),
                ctx.shipments().size(),
                riders.size(),
                opts.runId()
            );
            return;
        }

        benchTraceCollector.recordBatch(
            ctx.shipments().stream().map(PlanningShipmentSnapshot::orderId).toList()
        );

        PlanningPoolContext poolContext = poolContextFactory.forPool(poolId);
        int batchMax = effective.effectiveBatchMax(opts.optimizerOverride());

        PlanningOptimizationInput input = new PlanningOptimizationInput(
            ctx.agents(),
            ctx.shipments(),
            batchMax,
            effective.plannerMaxRoutingCalls(),
            effective.maxActiveOrdersPerRider(),
            effective.loadPenaltyMeters(),
            effective.fairnessReservedSlots(),
            true,
            ctx.activePlansByRiderId(),
            now,
            effective.policiesSnapshot(),
            poolId,
            poolContext
        );

        planningMetricsService.beginMatrixTracking();
        PlanningResult result = optimizer.optimize(input, travelCostsEstimator, opts.optimizerOverride());
        PlanningRunStats stats = planningMetricsService.enrichWithWaitStats(
            ctx.shipments(),
            input.optimizationClock(),
            result.stats()
        );

        for (PlanningProposal p : result.proposals()) {
            benchTraceCollector.recordProposal(p.orderId(), p.riderId());
        }

        Map<String, Integer> assignFailures = new HashMap<>();
        int persisted = 0;
        for (PlanningProposal p : result.proposals()) {
            try {
                orderService.assignRider(p.orderId(), p.riderId(), null);
                persisted++;
                log.info(
                    "planning_assigned pool={} order={} rider={} run_id={}",
                    poolId,
                    p.orderId(),
                    p.riderId(),
                    opts.runId()
                );
            } catch (Exception ex) {
                String reason = classifyAssignFailure(ex.getMessage());
                assignFailures.merge(reason, 1, Integer::sum);
                log.debug(
                    "planning_assign_skipped pool={} order={} rider={} reason={} run_id={}",
                    poolId,
                    p.orderId(),
                    p.riderId(),
                    ex.getMessage(),
                    opts.runId()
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
        if (opts.runId() != null && !opts.runId().isBlank()) {
            log.info(
                "planning_run_complete pool={} run_id={} optimizer={} persisted={} overrides={}",
                poolId,
                opts.runId(),
                stats.optimizerUsed(),
                persisted,
                !overrides.isEmpty()
            );
        }
    }

    public List<Long> poolIdsWithReadyOrders() {
        return orderDao.findDistinctPoolIdsWithReadyOrders();
    }

    int resolveReadyFetchLimit(long poolId, long readyCount) {
        return PlanningEffectiveConfig.from(props, shiftsProperties.getEndSlackMinutes())
            .resolveReadyFetchLimit(readyCount);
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
