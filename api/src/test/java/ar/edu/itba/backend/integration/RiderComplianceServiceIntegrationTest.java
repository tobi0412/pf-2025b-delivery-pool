package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.RiderComplianceService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class RiderComplianceServiceIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private RiderComplianceService complianceService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void recordShiftNoShow_persistsEvent() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        var pool = rider.getPool();

        complianceService.recordShiftNoShow(rider, pool, 42L);

        var events = complianceService.listByPool(scenario.poolId(), 10);
        assertEquals(1, events.size());
        assertEquals(ComplianceEventCode.SHIFT_NO_SHOW, events.getFirst().code());
        assertEquals(scenario.riderId(), events.getFirst().riderId());
    }

    @Test
    void recordOrderAbandoned_persistsWithOrderMetadata() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setRider(rider);
        order.setStatus(OrderStatus.IN_TRAVEL);
        entityManager.merge(order);

        complianceService.recordOrderAbandoned(rider, rider.getPool(), order);

        var events = complianceService.listForRider(scenario.riderId(), 10);
        assertEquals(1, events.size());
        assertEquals(ComplianceEventCode.ORDER_ABANDONED, events.getFirst().code());
        assertTrue(events.getFirst().metadataJson().contains("\"order_id\":" + scenario.orderId()));
    }

    @Test
    void listByPoolPage_supportsCursorPagination() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        var pool = rider.getPool();

        for (int i = 0; i < 5; i++) {
            complianceService.recordCashSettlementRejectedBlock(rider, pool, i + 1);
        }

        var firstPage = complianceService.listByPoolPage(scenario.poolId(), null, 3);
        assertEquals(3, firstPage.items().size());
        assertTrue(firstPage.hasMore());
        assertNotNull(firstPage.nextCursor());

        var secondPage = complianceService.listByPoolPage(
            scenario.poolId(),
            firstPage.nextCursor(),
            3
        );
        assertEquals(2, secondPage.items().size());
        assertFalse(secondPage.hasMore());
    }
}
