package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlanningBatchRankerTest {

    private final PlanningBatchRanker ranker = new PlanningBatchRanker();

    @Test
    void emptyInputReturnsEmptyBatch() {
        var batch = ranker.buildAssignmentBatch(
            List.of(),
            List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true)),
            PlanningTestFixtures.defaultPolicies(),
            PlanningTestFixtures.BASE_TIME,
            25,
            3
        );
        assertTrue(batch.isEmpty());
    }

    @Test
    void overdueReadyTimeIncreasesPriority() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var rider = PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true);
        var overdue = new PlanningShipmentSnapshot(
            100, 1, -34.70, -58.50,
            PlanningTestFixtures.BASE_TIME.minusMinutes(60),
            PlanningTestFixtures.BASE_TIME.minusMinutes(10),
            -34.71, -58.51,
            java.math.BigDecimal.TEN,
            null
        );
        var future = new PlanningShipmentSnapshot(
            101, 2, -34.601, -58.381,
            PlanningTestFixtures.BASE_TIME.minusMinutes(5),
            PlanningTestFixtures.BASE_TIME.plusHours(2),
            -34.602, -58.382,
            java.math.BigDecimal.TEN,
            null
        );
        var batch = ranker.buildAssignmentBatch(List.of(future, overdue), List.of(rider), policies,
            PlanningTestFixtures.BASE_TIME, 1, 0);
        assertEquals(100L, batch.getFirst().orderId());
    }

    @Test
    void excludesShipmentsBeforeReadyWindowWhenConfigured() {
        var policies = new PlanningPoliciesSnapshot(
            1.0, 0.001, 0.0, 2.0, 15, 0.85,
            45, 0.5, 10, 8,
            true,
            600, 180, 300, 45, 2, 25, 15, 15,
            false, 0.01, 8, 5, 1500, 6.0, 9.0, 11, 15, 18, 0.85
        );
        var rider = PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true);
        var tooEarly = new PlanningShipmentSnapshot(
            50, 1, -34.6, -58.38,
            PlanningTestFixtures.BASE_TIME,
            PlanningTestFixtures.BASE_TIME.plusHours(3),
            -34.61, -58.39,
            java.math.BigDecimal.TEN,
            null
        );
        var batch = ranker.buildAssignmentBatch(List.of(tooEarly), List.of(rider), policies,
            PlanningTestFixtures.BASE_TIME, 5, 0);
        assertTrue(batch.isEmpty());
    }

    @Test
    void oldPendingOrderEntersBatchDespiteDistance() {
        var now = PlanningTestFixtures.BASE_TIME;
        var policies = PlanningTestFixtures.defaultPolicies();
        var nearRider = PlanningTestFixtures.agent(1, -34.60, -58.38, 0, true);
        var oldFar = PlanningTestFixtures.shipment(100, 1, -34.70, -58.50, 60, -34.71, -58.51);
        var youngNear = PlanningTestFixtures.shipmentNear(101, 2, -34.601, -58.381, 2);

        var batch = ranker.buildAssignmentBatch(List.of(oldFar, youngNear), List.of(nearRider), policies, now, 1, 1);

        assertTrue(batch.stream().anyMatch(s -> s.orderId() == 100L));
    }

    @Test
    void batchSizeNeverExceedsMax() {
        int maxBatch = 25;
        var shipments = PlanningTestFixtures.shipmentsGrid(200, -34.6, -58.38, 0.002);
        var riders = PlanningTestFixtures.ridersOnGrid(15, -34.6, -58.38, 0.01);

        var batch = ranker.buildAssignmentBatch(
            shipments,
            riders,
            PlanningTestFixtures.defaultPolicies(),
            PlanningTestFixtures.BASE_TIME,
            maxBatch,
            5
        );

        assertTrue(batch.size() <= maxBatch);
    }

    @Test
    void respectsMaxOrdersPerBusinessInBatch() {
        var policies = new PlanningPoliciesSnapshot(
            1.0, 0.001, 0.0, 0, 5, 0, 45, 0.5, 0, 2,
            false, 600, 180, 300, 45, 2, 25, 15, 15,
            false, 0.01, 8, 5, 1500, 6.0, 9.0, 11, 15, 18, 0.85
        );
        var shipments = IntStream.range(0, 20)
            .mapToObj(i -> PlanningTestFixtures.shipmentNear(i + 1, 999, -34.6 + i * 0.001, -58.38, i))
            .toList();
        var riders = List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true));

        var batch = ranker.buildAssignmentBatch(shipments, riders, policies, PlanningTestFixtures.BASE_TIME, 20, 0);

        long business999 = batch.stream().filter(s -> s.businessId() == 999).count();
        assertTrue(business999 <= 2);
    }

    @Test
    void reservedSlotsAlwaysIncludeOldestPending() {
        int reserved = 5;
        var shipments = IntStream.range(0, 50)
            .mapToObj(i -> PlanningTestFixtures.shipment(i + 1, 1, -34.6, -58.38, 50 - i, -34.61, -58.39))
            .toList();
        var riders = PlanningTestFixtures.ridersOnGrid(5, -34.6, -58.38, 0.05);

        var batch = ranker.buildAssignmentBatch(
            shipments,
            riders,
            PlanningTestFixtures.defaultPolicies(),
            PlanningTestFixtures.BASE_TIME,
            25,
            reserved
        );

        Set<Long> oldestIds = new HashSet<>();
        for (int i = 0; i < reserved; i++) {
            oldestIds.add((long) (i + 1));
        }
        for (Long id : oldestIds) {
            assertTrue(batch.stream().anyMatch(s -> s.orderId() == id), "order " + id + " should be in batch via fairness");
        }
    }

    @ParameterizedTest
    @ValueSource(ints = { 50, 200, 500 })
    void largePendingPoolCompletesQuickly(int count) {
        long start = System.nanoTime();
        var batch = ranker.buildAssignmentBatch(
            PlanningTestFixtures.shipmentsGrid(count, -34.6, -58.38, 0.001),
            PlanningTestFixtures.ridersOnGrid(30, -34.6, -58.38, 0.008),
            PlanningTestFixtures.defaultPolicies(),
            PlanningTestFixtures.BASE_TIME,
            25,
            5
        );
        long ms = (System.nanoTime() - start) / 1_000_000;
        assertTrue(batch.size() <= 25);
        assertTrue(ms < 5000, "batch ranking took " + ms + "ms for " + count + " shipments");
    }
}
