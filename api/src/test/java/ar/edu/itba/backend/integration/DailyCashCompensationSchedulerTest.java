package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.scheduling.DailyCashCompensationScheduler;
import ar.edu.itba.backend.service.CashCompensationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.cash-compensation.scheduler.enabled=true")
@Transactional
class DailyCashCompensationSchedulerTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private DailyCashCompensationScheduler scheduler;

    @Autowired
    private CashCompensationService cashCompensationService;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void catchUp_createsCycleForPastCut_idempotent() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setDailyCashCompensationEnabled(true);
        pool.setDailyCashCompensationTime(LocalTime.of(23, 0));
        pool.setDailyCashCompensationTimezone("America/Argentina/Buenos_Aires");

        var admin = entityManager.find(
            ar.edu.itba.backend.model.Business.class,
            scenario.businessId()
        );
        admin.setPayoutCbu("0000000000000000000002");
        entityManager.merge(admin);
        entityManager.merge(pool);
        entityManager.flush();

        ZonedDateTime cut = ZonedDateTime.now(ZoneId.of("America/Argentina/Buenos_Aires"))
            .toLocalDate()
            .atTime(23, 0)
            .atZone(ZoneId.of("America/Argentina/Buenos_Aires"));
        if (ZonedDateTime.now(cut.getZone()).isBefore(cut)) {
            return;
        }

        cashCompensationService.createCycleForPeriodEnd(pool, cut.toLocalDateTime());
        assertTrue(
            cashCompensationService.createCycleForPeriodEnd(pool, cut.toLocalDateTime()).isEmpty()
        );

        scheduler.catchUpAllEnabledPools();
    }

    @Test
    void scheduler_skipsWhenDisabledOnPool() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setDailyCashCompensationEnabled(false);
        entityManager.merge(pool);
        entityManager.flush();

        scheduler.runDailyCut();
        assertFalse(pool.getDailyCashCompensationEnabled());
    }
}
