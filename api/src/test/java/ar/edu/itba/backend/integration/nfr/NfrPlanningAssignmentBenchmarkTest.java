package ar.edu.itba.backend.integration.nfr;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import ar.edu.itba.backend.support.nfr.NfrLatencyStats;
import ar.edu.itba.backend.support.nfr.NfrMetricsReporter;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * Tiempo de asignación end-to-end: servicio + BD + optimizador (sin Geoapify externo).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class NfrPlanningAssignmentBenchmarkTest {

    private static final int WARMUP = 3;
    private static final int SINGLE_ORDER_RUNS = 25;
    private static final int HIGH_VOLUME_ORDERS = 100;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void measureAssignmentLatency() {
        NfrMetricsReporter.section("Asignacion E2E assignForPool");
        NfrMetricsReporter.note("entorno=SpringBoot_integration H2 profile=test provider=local");

        for (int i = 0; i < WARMUP; i++) {
            runSingleAssignment();
        }

        List<Double> singleOrderMs = new ArrayList<>(SINGLE_ORDER_RUNS);
        for (int i = 0; i < SINGLE_ORDER_RUNS; i++) {
            singleOrderMs.add(runSingleAssignment());
        }

        NfrLatencyStats.reportLatency(
            "planning_e2e",
            "assign_single_order",
            "PoolAutoAssignmentService.assignForPool",
            NfrLatencyStats.fromSamplesMs(singleOrderMs)
        );

        Double highVolumeMs = transactionTemplate.execute(status -> {
            var scenario = fixture.seedSingleRiderPendingOrder();
            for (int i = 1; i < HIGH_VOLUME_ORDERS; i++) {
                fixture.addPendingOrder(scenario.businessId(), i);
            }
            entityManager.flush();
            long poolId = scenario.poolId();

            entityManager.clear();
            long start = System.nanoTime();
            autoAssignment.assignForPool(poolId);
            return NfrLatencyStats.toMillis(start);
        });

        assertNotNull(highVolumeMs);
        NfrMetricsReporter.metric(
            "planning_e2e",
            "assign_high_volume",
            "PoolAutoAssignmentService.assignForPool",
            "pending_orders",
            HIGH_VOLUME_ORDERS,
            "orders"
        );
        NfrMetricsReporter.metric(
            "planning_e2e",
            "assign_high_volume",
            "PoolAutoAssignmentService.assignForPool",
            "elapsed_ms",
            highVolumeMs,
            "ms"
        );
    }

    private double runSingleAssignment() {
        record Seed(long poolId, long orderId) {}

        Seed seed = transactionTemplate.execute(status -> {
            var scenario = fixture.seedSingleRiderPendingOrder();
            entityManager.flush();
            return new Seed(scenario.poolId(), scenario.orderId());
        });
        assertNotNull(seed);
        entityManager.clear();

        long start = System.nanoTime();
        autoAssignment.assignForPool(seed.poolId());
        double elapsed = NfrLatencyStats.toMillis(start);

        var order = orderDao.findById(seed.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
        return elapsed;
    }
}
