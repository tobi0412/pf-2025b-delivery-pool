package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.scheduling.SettlementOverdueBlockScheduler;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = {
    "app.cash-settlement.overdue-block-enabled=true",
    "app.cash-settlement.overdue-block-hours=24"
})
@Transactional
class SettlementOverdueBlockSchedulerTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private SettlementOverdueBlockScheduler scheduler;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void overdueSettlementRequired_riderGetsBlocked() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("5000"));
        rider.setCurrentCashAmount(new BigDecimal("5000"));
        rider.setCashLimitExceededAt(LocalDateTime.now().minusHours(30));
        rider.setCashSettlementBlocked(false);
        entityManager.merge(rider);
        entityManager.flush();

        scheduler.blockOverdueRiders();
        entityManager.flush();
        entityManager.clear();

        Rider updated = riderDao.findById(scenario.riderId()).orElseThrow();
        assertTrue(Boolean.TRUE.equals(updated.getCashSettlementBlocked()));
    }

    @Test
    void recentExceededAt_doesNotBlock() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("5000"));
        rider.setCurrentCashAmount(new BigDecimal("5000"));
        rider.setCashLimitExceededAt(LocalDateTime.now().minusHours(2));
        rider.setCashSettlementBlocked(false);
        entityManager.merge(rider);
        entityManager.flush();

        scheduler.blockOverdueRiders();
        entityManager.flush();
        entityManager.clear();

        Rider updated = riderDao.findById(scenario.riderId()).orElseThrow();
        assertFalse(Boolean.TRUE.equals(updated.getCashSettlementBlocked()));
    }
}
