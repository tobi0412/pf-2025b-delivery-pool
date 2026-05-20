package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.scheduling.LiquidationPeriodScheduler;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class LiquidationSchedulerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private LiquidationPeriodScheduler scheduler;

    @Autowired
    private LiquidationJpaDao liquidationJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void closeWeekIfNeeded_createsClosedLiquidation_idempotentOnSecondRun() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        entityManager.flush();

        LocalDateTime start = LocalDateTime.now().minusWeeks(1).with(java.time.DayOfWeek.MONDAY).toLocalDate().atStartOfDay();
        LocalDateTime end = start.toLocalDate().plusDays(6).atTime(LocalTime.of(23, 59, 59));

        scheduler.closeWeekIfNeeded(scenario.poolId(), start, end);
        entityManager.flush();

        var list = liquidationJpaDao.findByPoolId(scenario.poolId(), 10);
        assertEquals(1, list.size());
        assertEquals(LiquidationStatus.CLOSED, list.getFirst().getStatus());
        assertNotNull(list.getFirst().getHonorarioSnapshot());

        scheduler.closeWeekIfNeeded(scenario.poolId(), start, end);
        entityManager.flush();
        assertEquals(1, liquidationJpaDao.findByPoolId(scenario.poolId(), 10).size());
    }

    @Test
    void existsClosedOverlappingPeriod_detectsOverlap() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        LocalDateTime start = LocalDateTime.of(2026, 5, 5, 0, 0);
        LocalDateTime end = LocalDateTime.of(2026, 5, 11, 23, 59, 59);
        assertFalse(liquidationJpaDao.existsClosedOverlappingPeriod(scenario.poolId(), start, end));
        scheduler.closeWeekIfNeeded(scenario.poolId(), start, end);
        entityManager.flush();
        org.junit.jupiter.api.Assertions.assertTrue(
            liquidationJpaDao.existsClosedOverlappingPeriod(scenario.poolId(), start, end)
        );
    }
}
